import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAuthenticatedRequest } from "../api/useAuthenticatedRequest";
import { useAuth } from "../auth/AuthContext";
import { useSocket } from "../hooks/useSocket";
import type { CirclePresenceEvent, CircleSnapshot } from "./types";

interface CircleState {
  snapshot: CircleSnapshot | null;
  loading: boolean;
  error: boolean;
  presenceKnown: boolean;
  activate: () => void;
  refresh: () => Promise<void>;
}

const CircleContext = createContext<CircleState | null>(null);

export function CircleProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  // A different account gets an entirely new store, including outstanding reads.
  return (
    <CircleSession key={user?.id ?? "guest"} userId={user?.id ?? null}>
      {children}
    </CircleSession>
  );
}

function CircleSession({
  children,
  userId,
}: {
  children: ReactNode;
  userId: string | null;
}) {
  const request = useAuthenticatedRequest();
  const socket = useSocket();
  const [enabled, setEnabled] = useState(false);
  const [snapshot, setSnapshot] = useState<CircleSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [presenceKnown, setPresenceKnown] = useState(false);
  const sequence = useRef(0);
  const connectionVersion = useRef(0);
  const presenceDuringRead = useRef<Map<string, boolean> | null>(null);
  const activate = useCallback(() => setEnabled(true), []);

  const refresh = useCallback(async () => {
    if (!userId) return;
    const current = ++sequence.current;
    const version = connectionVersion.current;
    const liveChanges = new Map<string, boolean>();
    presenceDuringRead.current = liveChanges;
    setLoading(true);
    setError(false);
    setPresenceKnown(false);
    try {
      const data = await request<CircleSnapshot>("/users/me/circle");
      if (current !== sequence.current) return;
      if (
        !data ||
        !Array.isArray(data.friends) ||
        !Array.isArray(data.incoming) ||
        !Array.isArray(data.outgoing)
      ) {
        throw new Error("Invalid Circle snapshot");
      }
      setSnapshot({
        ...data,
        friends: data.friends.map((friend) =>
          liveChanges.has(friend.user.id)
            ? { ...friend, online: liveChanges.get(friend.user.id)! }
            : friend,
        ),
      });
      setPresenceKnown(
        socket.connected && version === connectionVersion.current,
      );
    } catch {
      if (current !== sequence.current) return;
      // Do not present a failed API as an empty Circle or retain revoked peers.
      setSnapshot(null);
      setError(true);
    } finally {
      if (current === sequence.current) {
        setLoading(false);
        presenceDuringRead.current = null;
      }
    }
  }, [request, socket, userId]);

  useEffect(() => {
    if (!enabled || !userId) return;
    const connected = () => {
      connectionVersion.current++;
      void refresh();
    };
    const disconnected = () => {
      connectionVersion.current++;
      setPresenceKnown(false);
    };
    const changed = () => {
      setSnapshot(null);
      void refresh();
    };
    const presence = (event: CirclePresenceEvent) => {
      if (
        !socket.connected ||
        !event ||
        typeof event.user_id !== "string" ||
        typeof event.online !== "boolean"
      )
        return;
      presenceDuringRead.current?.set(event.user_id, event.online);
      setSnapshot(
        (current) =>
          current && {
            ...current,
            friends: current.friends.map((friend) =>
              friend.user.id === event.user_id
                ? { ...friend, online: event.online }
                : friend,
            ),
          },
      );
    };
    socket.on("connect", connected);
    socket.on("disconnect", disconnected);
    socket.on("connect_error", disconnected);
    socket.on("circle.changed", changed);
    socket.on("circle.presence", presence);
    void refresh();
    return () => {
      sequence.current++;
      socket.off("connect", connected);
      socket.off("disconnect", disconnected);
      socket.off("connect_error", disconnected);
      socket.off("circle.changed", changed);
      socket.off("circle.presence", presence);
    };
  }, [enabled, userId, socket, refresh]);

  return (
    <CircleContext.Provider
      value={{ snapshot, loading, error, presenceKnown, activate, refresh }}
    >
      {children}
    </CircleContext.Provider>
  );
}

export function useCircle() {
  const state = useContext(CircleContext);
  if (!state) throw new Error("useCircle must be used inside CircleProvider");
  useEffect(state.activate, [state.activate]);
  return state;
}
