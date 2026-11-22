import { useEffect, useState, type ReactNode } from "react";
import { io } from "socket.io-client";
import { useAuth } from "../auth/AuthContext";
import { SocketContext } from "./useSocket";

const WS_URL =
  import.meta.env.VITE_WS_URL ||
  (import.meta.env.DEV ? "https://localhost" : window.location.origin);

export function SocketProvider({ children }: { children: ReactNode }) {
  const {
    accessToken,
    isAuthenticated,
    loading,
    refreshAccessToken,
    refreshUser,
  } = useAuth();

  const [socket] = useState(() =>
    io(WS_URL, {
      autoConnect: false,
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    }),
  );

  useEffect(() => {
    function resetConnection() {
      socket.disconnect();
      socket.auth = {};

      // Prevent buffered events crossing between sessions.
      socket.sendBuffer.length = 0;
      socket.receiveBuffer.length = 0;
    }

    if (loading || !isAuthenticated || !accessToken) {
      resetConnection();
      return;
    }

    socket.auth = { token: accessToken };
    let active = true;
    let refreshAttempted = false;
    const recoverSession = () => {
      if (refreshAttempted) return;
      refreshAttempted = true;
      void refreshAccessToken()
        .then(async (token) => {
          await refreshUser();
          // A changed token reconnects through the effect; an identical token
          // needs an explicit retry because AuthContext may not rerender.
          if (active && token === accessToken) {
            socket.auth = { token };
            socket.connect();
          }
        })
        .catch(() => {
          /* AuthContext clears a failed session. */
        });
    };
    const disconnected = (reason: string) => {
      if (reason === "io server disconnect") recoverSession();
    };
    const connectionError = (error: Error) => {
      if (error.message === "Unauthorized") recoverSession();
    };
    socket.on("disconnect", disconnected);
    socket.on("connect_error", connectionError);
    socket.connect();

    return () => {
      active = false;
      socket.off("disconnect", disconnected);
      socket.off("connect_error", connectionError);
      resetConnection();
    };
  }, [
    socket,
    accessToken,
    isAuthenticated,
    loading,
    refreshAccessToken,
    refreshUser,
  ]);

  return (
    <SocketContext.Provider value={socket}>{children}</SocketContext.Provider>
  );
}
