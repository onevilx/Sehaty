import { useContext, useEffect } from "react";
import { SocketContext } from "./useSocket";

/** Invalidation + reconnect recovery; bounded polling recovers missed/offline events. */
export function useLiveAnalytics(reload: () => Promise<void>) {
  const socket = useContext(SocketContext);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let active = true;
    let inFlight = false;
    let pending = false;
    const refresh = () => {
      if (!active || document.visibilityState === "hidden") return;
      if (inFlight) {
        pending = true;
        return;
      }
      if (timer) return;
      timer = setTimeout(async () => {
        timer = undefined;
        inFlight = true;
        try {
          await reload();
        } finally {
          inFlight = false;
          if (pending) {
            pending = false;
            refresh();
          }
        }
      }, 200);
    };
    socket?.on("analytics.updated", refresh);
    socket?.on("connect", refresh);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    const poll = setInterval(refresh, 30000);
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
      clearInterval(poll);
      socket?.off("analytics.updated", refresh);
      socket?.off("connect", refresh);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [socket, reload]);
}
