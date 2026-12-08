import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { useAuth } from "../../auth/AuthContext";
import i18n from "../../i18n";
import { useSocket } from "../../hooks/useSocket";
import type {
  ApprovedArrival,
  QueueConnectionState,
  QueueEntryStatus,
  ReceptionQueueResource,
} from "./queue-types";

interface ResourceRecord {
  id: string;
  name: string;
  avatarUrl?: string | null;
  type: string;
  status: string;
  avgServiceMin: number;
  createdAt: string;
}

interface ResourcePage {
  items: ResourceRecord[];
}

interface StaffBooking {
  id: string;
  resourceId: string;
  status: string;
  patientName: string | null;
  patientAvatarUrl?: string | null;
  resourceName: string | null;
  resourceAvatarUrl?: string | null;
  resourceType?: string | null;
  slotStartAt: string | null;
}

interface StaffBookingPage {
  items: StaffBooking[];
}

interface QueueSnapshot {
  resource: {
    id: string;
    name: string;
    status: string;
    avgServiceMin: number;
  };
  entries: Array<{
    id: string;
    bookingId: string;
    position: number;
    currentRank: number;
    peopleAhead: number;
    status: QueueEntryStatus;
    enqueuedAt: string;
    estimatedMinutes: number;
  }>;
}

function normalizeResourceType(type: string): "DOCTOR" | "MACHINE" {
  return type.toUpperCase() === "DOCTOR" ? "DOCTOR" : "MACHINE";
}

function normalizeResourceStatus(
  status: string,
): ReceptionQueueResource["status"] {
  const normalized = status.toUpperCase();

  if (
    normalized === "ONLINE" ||
    normalized === "OFFLINE" ||
    normalized === "PAUSED" ||
    normalized === "BROKEN" ||
    normalized === "MAINTENANCE"
  ) {
    return normalized;
  }

  return "OFFLINE";
}

export function useReceptionQueue() {
  const authenticatedRequest = useAuthenticatedRequest();
  const { hasPermission } = useAuth();
  const socket = useSocket();
  const canCheckIn = hasPermission("create", "queue");
  const generation = useRef(0);
  const [resourceCatalog, setResourceCatalog] = useState<ResourceRecord[]>([]);
  const [snapshots, setSnapshots] = useState<Record<string, QueueSnapshot>>({});
  const [bookings, setBookings] = useState<StaffBooking[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [checkingInId, setCheckingInId] = useState<string | null>(null);
  const [connectionState, setConnectionState] = useState<QueueConnectionState>(
    socket.connected ? "connected" : "reconnecting",
  );

  const loadQueue = useCallback(async () => {
    const current = ++generation.current;
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const [resourcePage, bookingPage] = await Promise.all([
        authenticatedRequest<ResourcePage>("/resources?page=1&pageSize=100"),
        authenticatedRequest<StaffBookingPage>(
          "/booking?status=APPROVED,IN_QUEUE,IN_PROGRESS&page=1&pageSize=100",
        ),
      ]);

      const orderedResources = [...resourcePage.items].sort(
        (left, right) =>
          left.createdAt.localeCompare(right.createdAt) ||
          left.name.localeCompare(right.name),
      );
      const snapshotResults = await Promise.allSettled(
        orderedResources.map((resource) =>
          authenticatedRequest<QueueSnapshot>(`/queue/${resource.id}`),
        ),
      );
      const accessibleResources: ResourceRecord[] = [];
      const nextSnapshots: Record<string, QueueSnapshot> = {};

      snapshotResults.forEach((result, index) => {
        if (result.status !== "fulfilled") return;

        const resource = orderedResources[index];
        accessibleResources.push(resource);
        nextSnapshots[resource.id] = result.value;
      });

      if (resourcePage.items.length > 0 && accessibleResources.length === 0) {
        const firstFailure = snapshotResults.find(
          (result) => result.status === "rejected",
        );
        throw firstFailure?.status === "rejected"
          ? firstFailure.reason
          : new Error("Unable to access clinic queues");
      }

      if (current !== generation.current) return;
      setResourceCatalog(accessibleResources);
      setSnapshots(nextSnapshots);
      setBookings(bookingPage.items);
    } catch (error) {
      if (current !== generation.current) return;
      setErrorMessage(
        error instanceof Error
          ? error.message
          : i18n.t("queue.errorTitle", { ns: "reception" }),
      );
    } finally {
      if (current === generation.current) setIsLoading(false);
    }
  }, [authenticatedRequest]);

  useEffect(() => {
    void loadQueue();
    return () => {
      generation.current++;
    };
  }, [loadQueue]);

  useEffect(() => {
    const joinResourceRooms = () => {
      resourceCatalog.forEach((resource) => {
        socket.emit("join-queue", { resourceId: resource.id });
      });
    };
    const handleConnect = () => {
      setConnectionState("connected");
      joinResourceRooms();
      void loadQueue();
    };
    const handleDisconnect = () => setConnectionState("reconnecting");
    const handleConnectError = () => setConnectionState("disconnected");

    const handleBookingUpdated = () => {
      void loadQueue();
    };
    const handleSnapshot = (snapshot: QueueSnapshot) => {
      setSnapshots((current) => ({
        ...current,
        [snapshot.resource.id]: snapshot,
      }));
    };

    setConnectionState(socket.connected ? "connected" : "reconnecting");
    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("connect_error", handleConnectError);
    socket.on("queue-snapshot", handleSnapshot);
    socket.on("queue-updated", handleSnapshot);
    socket.on("booking.updated", handleBookingUpdated);

    if (socket.connected) joinResourceRooms();

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("connect_error", handleConnectError);
      socket.off("queue-snapshot", handleSnapshot);
      socket.off("queue-updated", handleSnapshot);
      socket.off("booking.updated", handleBookingUpdated);
    };
  }, [loadQueue, resourceCatalog, socket]);

  const bookingDetails = useMemo(
    () => new Map(bookings.map((booking) => [booking.id, booking])),
    [bookings],
  );

  const resources = useMemo<ReceptionQueueResource[]>(
    () =>
      resourceCatalog.map((resource) => {
        const snapshot = snapshots[resource.id];

        return {
          id: resource.id,
          name: snapshot?.resource.name ?? resource.name,
          type: normalizeResourceType(resource.type),
          avatarUrl: resource.avatarUrl,
          status: normalizeResourceStatus(
            snapshot?.resource.status ?? resource.status,
          ),
          avgServiceMin:
            snapshot?.resource.avgServiceMin ?? resource.avgServiceMin,
          entries: (snapshot?.entries ?? []).map((entry) => {
            const booking = bookingDetails.get(entry.bookingId);

            return {
              ...entry,
              patientName:
                booking?.patientName ??
                i18n.t("queue.fallback.patient", { ns: "reception" }),
              patientAvatarUrl: booking?.patientAvatarUrl,
              scheduledAt: booking?.slotStartAt ?? null,
            };
          }),
        };
      }),
    [bookingDetails, resourceCatalog, snapshots],
  );

  const approvedArrivals = useMemo<ApprovedArrival[]>(
    () =>
      bookings
        .filter((booking) => booking.status === "APPROVED")
        .map((booking) => ({
          id: booking.id,
          patientName:
            booking.patientName ??
            i18n.t("queue.fallback.patient", { ns: "reception" }),
          resourceName:
            booking.resourceName ??
            i18n.t("queue.fallback.resource", { ns: "reception" }),
          patientAvatarUrl: booking.patientAvatarUrl,
          resourceAvatarUrl: booking.resourceAvatarUrl,
          resourceType: booking.resourceType,
          slotStartAt: booking.slotStartAt,
        })),
    [bookings],
  );

  const checkIn = useCallback(
    async (bookingId: string) => {
      if (!canCheckIn) return;

      setCheckingInId(bookingId);
      setActionError(null);

      try {
        await authenticatedRequest(`/reviews/${bookingId}/queue`, {
          method: "POST",
        });
        await loadQueue();
      } catch (error) {
        setActionError(
          error instanceof Error
            ? error.message
            : i18n.t("queue.errors.checkIn", { ns: "reception" }),
        );
      } finally {
        setCheckingInId(null);
      }
    },
    [authenticatedRequest, canCheckIn, loadQueue],
  );

  return {
    resources,
    approvedArrivals,
    isLoading,
    errorMessage,
    actionError,
    checkingInId,
    connectionState,
    canCheckIn,
    refresh: loadQueue,
    checkIn,
  };
}

