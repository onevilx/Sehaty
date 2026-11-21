import { useContext, useEffect } from "react";
import { SocketContext } from "./useSocket";

export interface BookingUpdate {
  bookingId: string;
  resourceId: string;
  status: string;
}

/** Invalidate REST data after committed events and recover changes missed while offline. */
export function useBookingUpdates(
  reload: () => Promise<void>,
  scope: { resourceId?: string; bookingId?: string } = {},
) {
  const socket = useContext(SocketContext);
  const { resourceId, bookingId } = scope;
  useEffect(() => {
    if (!socket) return;
    let active = true;
    let running = false;
    let pending = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      if (!active || document.visibilityState === "hidden") return;
      pending = true;
      if (running || timer) return;
      timer = setTimeout(async () => {
        timer = undefined;
        if (!active) return;
        pending = false;
        running = true;
        try {
          await reload();
        } finally {
          running = false;
          if (active && pending) refresh();
        }
      }, 100);
    };
    const changed = (event: BookingUpdate) => {
      if (!event || typeof event.bookingId !== "string") return;
      if (bookingId && bookingId !== event.bookingId) return;
      if (resourceId && resourceId !== event.resourceId) return;
      refresh();
    };
    socket.on("booking.updated", changed);
    socket.on("connect", refresh);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    if (socket.connected) refresh();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
      socket.off("booking.updated", changed);
      socket.off("connect", refresh);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [socket, reload, resourceId, bookingId]);
}
