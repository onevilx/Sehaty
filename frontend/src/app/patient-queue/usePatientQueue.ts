import { useEffect, useState } from "react";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { useSocket } from "../../hooks/useSocket";
import {
  isPatientQueueStatus,
  type PatientQueueStatus,
  type QueueConnection,
} from "./queue-types";

const REFRESH_INTERVAL_MS = 30000;

interface QueueState {
  bookingId: string;
  data: PatientQueueStatus | null;
  loading: boolean;
  error: boolean;
  updatedAt: number | null;
}

/** Read only the owned booking's status; never join the staff resource room. */
export function usePatientQueue(bookingId: string | null) {
  const request = useAuthenticatedRequest();
  const socket = useSocket();
  const [state, setState] = useState<QueueState | null>(null);
  const [connection, setConnection] = useState<QueueConnection>(
    socket.connected ? "connected" : "reconnecting",
  );
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!bookingId) return;
    let active = true;
    let inFlight = false;
    let refreshAgain = false;
    const controller = new AbortController();
    setState((previous) => ({
      bookingId,
      data: previous?.bookingId === bookingId ? previous.data : null,
      loading: true,
      error: false,
      updatedAt: previous?.bookingId === bookingId ? previous.updatedAt : null,
    }));

    async function refresh() {
      if (!active) return;
      if (inFlight) {
        refreshAgain = true;
        return;
      }
      inFlight = true;
      try {
        const data = await request<unknown>(
          `/bookings/${encodeURIComponent(bookingId!)}/queue-status`,
          { signal: controller.signal },
        );
        if (!isPatientQueueStatus(data, bookingId!))
          throw new Error("Invalid patient queue response");
        if (active)
          setState({
            bookingId: bookingId!,
            data,
            loading: false,
            error: false,
            updatedAt: Date.now(),
          });
      } catch {
        if (active)
          setState((previous) => ({
            bookingId: bookingId!,
            data: previous?.bookingId === bookingId ? previous.data : null,
            loading: false,
            error: true,
            updatedAt:
              previous?.bookingId === bookingId ? previous.updatedAt : null,
          }));
      } finally {
        inFlight = false;
        if (active && refreshAgain) {
          refreshAgain = false;
          void refresh();
        }
      }
    }

    // Re-read authenticated HTTP state rather than trusting event order/payload.
    function onStatus(payload: unknown) {
      if (
        payload &&
        typeof payload === "object" &&
        "bookingId" in payload &&
        payload.bookingId === bookingId
      )
        void refresh();
    }
    function onConnect() {
      setConnection("connected");
      void refresh();
    }
    function onDisconnect() {
      setConnection("reconnecting");
    }
    function onConnectError() {
      setConnection("disconnected");
    }
    function onFocus() {
      if (document.visibilityState !== "hidden") void refresh();
    }

    setConnection(socket.connected ? "connected" : "reconnecting");
    socket.on("queue-status-updated", onStatus);
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("connect_error", onConnectError);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    const interval = window.setInterval(onFocus, REFRESH_INTERVAL_MS);
    void refresh();

    return () => {
      active = false;
      controller.abort();
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
      socket.off("queue-status-updated", onStatus);
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("connect_error", onConnectError);
    };
  }, [bookingId, request, socket, retry]);

  const current = state?.bookingId === bookingId ? state : null;
  return {
    data: current?.data ?? null,
    loading: Boolean(bookingId) && (!current || current.loading),
    error: current?.error ?? false,
    updatedAt: current?.updatedAt ?? null,
    connection,
    refresh: () => setRetry((value) => value + 1),
  };
}
