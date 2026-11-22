import { useContext, useEffect, useState } from "react";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { useAuth } from "../../auth/AuthContext";
import { SocketContext } from "../../hooks/useSocket";
import type { Notification } from "../../notifications/NotificationProvider";
import type { PatientBooking } from "./types";
import type { BookingUpdate } from "../../hooks/useBookingUpdates";

const BOOKING_STATUS_NOTIFICATIONS = new Set([
  "booking.approved",
  "booking.rejected",
  "patient.checked_in",
  "consultation.started",
  "consultation.completed",
]);

interface BookingState {
  userId: string | undefined;
  bookings: PatientBooking[];
  loading: boolean;
  error: string | null;
}

function mergeBookings(
  bookings: PatientBooking[],
  updates: Iterable<PatientBooking>,
) {
  const merged = new Map(bookings.map((booking) => [booking.id, booking]));
  for (const booking of updates) merged.set(booking.id, booking);
  return [...merged.values()].sort(
    (first, second) =>
      Date.parse(second.createdAt) - Date.parse(first.createdAt),
  );
}

/** Load the owned Booking array; resource names are optional display enrichment. */
export function usePatientBookings() {
  const request = useAuthenticatedRequest();
  const { user, hasPermission } = useAuth();
  const canRead = hasPermission("read", "booking");
  const userId = user?.id;
  const socket = useContext(SocketContext);
  const [state, setState] = useState<BookingState>({
    userId,
    bookings: [],
    loading: Boolean(userId),
    error: null,
  });
  const [reload, setReload] = useState(0);
  const [resourceNames, setResourceNames] = useState<Record<string, string>>(
    {},
  );
  useEffect(() => {
    if (!canRead) {
      setResourceNames({});
      setState({ userId, bookings: [], loading: false, error: null });
      return;
    }
    let active = true;
    const controller = new AbortController();
    let listVersion = 0;
    let listPending = false;
    const detailRequests = new Map<string, symbol>();
    const updatesDuringLoad = new Map<string, PatientBooking>();
    setResourceNames({});

    async function loadBookings() {
      const version = ++listVersion;
      // Reconnect/manual snapshots supersede older individual requests.
      detailRequests.clear();
      updatesDuringLoad.clear();
      listPending = true;
      setState((previous) => ({
        userId,
        bookings: previous.userId === userId ? previous.bookings : [],
        loading: Boolean(userId),
        error: null,
      }));
      if (!userId) return;
      try {
        const result = await request<PatientBooking[]>("/booking/mine", {
          signal: controller.signal,
        });
        if (active && version === listVersion) {
          setState({
            userId,
            bookings: mergeBookings(result, updatesDuringLoad.values()),
            loading: false,
            error: null,
          });
        }
      } catch (cause) {
        if (active && version === listVersion) {
          setState((previous) => ({
            ...previous,
            loading: false,
            error:
              cause instanceof Error
                ? cause.message
                : "Unable to load appointments.",
          }));
        }
      } finally {
        if (version === listVersion) {
          listPending = false;
          updatesDuringLoad.clear();
        }
      }
    }

    async function updateBooking(notification: Notification) {
      const bookingId = notification.payload?.bookingId;
      if (
        !active ||
        !userId ||
        notification.userId !== userId ||
        !BOOKING_STATUS_NOTIFICATIONS.has(notification.type) ||
        typeof bookingId !== "string" ||
        !bookingId
      ) {
        return;
      }

      await refetchBooking(bookingId);
    }

    async function refetchBooking(bookingId: string) {
      const requestId = Symbol();
      detailRequests.set(bookingId, requestId);
      try {
        const booking = await request<PatientBooking>(
          `/booking/${encodeURIComponent(bookingId)}`,
          { signal: controller.signal },
        );
        if (!active || detailRequests.get(bookingId) !== requestId) return;
        if (listPending) updatesDuringLoad.set(bookingId, booking);
        setState((previous) =>
          previous.userId === userId
            ? {
                ...previous,
                bookings: mergeBookings(previous.bookings, [booking]),
              }
            : previous,
        );
      } catch {
        if (active && detailRequests.get(bookingId) === requestId) {
          // Recover removals, missed changes, or an uncertain detail response.
          void loadBookings();
        }
      }
    }

    function reconnect() {
      if (active) void loadBookings();
    }

    function bookingUpdated(event: BookingUpdate) {
      if (
        active &&
        userId &&
        typeof event?.bookingId === "string" &&
        event.bookingId
      )
        void refetchBooking(event.bookingId);
    }

    socket?.on("notification", updateBooking);
    socket?.on("booking.updated", bookingUpdated);
    socket?.on("connect", reconnect);
    void loadBookings();
    return () => {
      active = false;
      controller.abort();
      socket?.off("notification", updateBooking);
      socket?.off("booking.updated", bookingUpdated);
      socket?.off("connect", reconnect);
    };
  }, [request, reload, socket, userId, canRead]);
  const ownsState = state.userId === userId && canRead;
  const bookings = ownsState ? state.bookings : [];
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    for (const id of new Set(
      bookings.map((booking) => booking.resourceId).filter(Boolean),
    )) {
      void request<{ name: string }>(`/resources/${encodeURIComponent(id)}`, {
        signal: controller.signal,
      })
        .then((resource) => {
          if (active)
            setResourceNames((names) => ({ ...names, [id]: resource.name }));
        })
        .catch(() => {});
    }
    return () => {
      active = false;
      controller.abort();
    };
  }, [bookings, request, userId]);
  return {
    bookings,
    resourceNames: ownsState ? resourceNames : {},
    loading: canRead && Boolean(userId) && (!ownsState || state.loading),
    error: !canRead
      ? "You do not have the required permissions"
      : ownsState
        ? state.error
        : null,
    refresh: () => setReload((value) => value + 1),
  };
}
