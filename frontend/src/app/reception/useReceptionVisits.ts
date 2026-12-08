import { useCallback, useEffect, useRef, useState } from "react";

import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { useAuth } from "../../auth/AuthContext";
import i18n from "../../i18n";
import { useSocket } from "../../hooks/useSocket";
import { loadBookingPages } from "./loadBookingPages";
import type { BookingUpdatedPayload } from "./realtime-types";
import type { ReceptionVisit, ReceptionVisitDetails } from "./visits-types";

const STAFF_STATUSES = [
  "SUBMITTED",
  "IN_REVIEW",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
  "IN_QUEUE",
  "IN_PROGRESS",
  "DONE",
].join(",");

export function useReceptionVisits() {
  const authenticatedRequest = useAuthenticatedRequest();
  const { hasPermission } = useAuth();
  const socket = useSocket();
  const canCheckIn = hasPermission("create", "queue");
  const [visits, setVisits] = useState<ReceptionVisit[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [checkingInId, setCheckingInId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const generation = useRef(0);

  const refresh = useCallback(async () => {
    const current = ++generation.current;
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const items = await loadBookingPages<ReceptionVisit>(
        authenticatedRequest,
        STAFF_STATUSES,
        () => current !== generation.current,
      );
      if (current === generation.current) setVisits(items);
    } catch (error) {
      if (current !== generation.current) return;
      setErrorMessage(
        error instanceof Error
          ? error.message
          : i18n.t("visits.states.appointmentsError", { ns: "reception" }),
      );
    } finally {
      if (current === generation.current) setIsLoading(false);
    }
  }, [authenticatedRequest]);

  useEffect(() => {
    void refresh();
    return () => {
      generation.current++;
    };
  }, [refresh]);

  useEffect(() => {
    const handleBookingUpdated = (_payload: BookingUpdatedPayload) => {
      void refresh();
    };
    const handleReconnect = () => {
      void refresh();
    };

    socket.on("booking.updated", handleBookingUpdated);
    socket.on("connect", handleReconnect);

    return () => {
      socket.off("booking.updated", handleBookingUpdated);
      socket.off("connect", handleReconnect);
    };
  }, [refresh, socket]);

  const loadDetails = useCallback(
    (bookingId: string) =>
      authenticatedRequest<ReceptionVisitDetails>(
        `/booking/${bookingId}/staff`,
      ),
    [authenticatedRequest],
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
        await refresh();
      } catch (error) {
        setActionError(
          error instanceof Error
            ? error.message
            : i18n.t("visits.errors.checkIn", { ns: "reception" }),
        );
        throw error;
      } finally {
        setCheckingInId(null);
      }
    },
    [authenticatedRequest, canCheckIn, refresh],
  );

  return {
    visits,
    isLoading,
    errorMessage,
    checkingInId,
    actionError,
    canCheckIn,
    refresh,
    loadDetails,
    checkIn,
  };
}

