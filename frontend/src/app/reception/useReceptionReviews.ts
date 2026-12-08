import { useCallback, useEffect, useState } from "react";

import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import i18n from "../../i18n";
import { useSocket } from "../../hooks/useSocket";
import { loadBookingPages } from "./loadBookingPages";
import type { BookingUpdatedPayload } from "./realtime-types";

export interface StaffReviewBooking {
  id: string;
  patientId: string;
  resourceId: string;
  slotId: string;
  type: string;
  status: "SUBMITTED" | "IN_REVIEW" | "APPROVED" | "REJECTED";
  createdAt: string;
  patientName: string | null;
  patientAvatarUrl?: string | null;
  resourceName: string | null;
  resourceAvatarUrl?: string | null;
  resourceType?: string | null;
  slotStartAt: string | null;
  documents: Array<{
    docType: string;
    status: string;
    correctionReason: string | null;
  }>;
}

export function useReceptionReviews() {
  const authenticatedRequest = useAuthenticatedRequest();
  const socket = useSocket();

  const [bookings, setBookings] = useState<StaffReviewBooking[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((current) => current + 1), []);

  useEffect(() => {
    const handleBookingUpdated = (_payload: BookingUpdatedPayload) => refresh();
    const handleReconnect = () => refresh();

    socket.on("booking.updated", handleBookingUpdated);
    socket.on("connect", handleReconnect);

    return () => {
      socket.off("booking.updated", handleBookingUpdated);
      socket.off("connect", handleReconnect);
    };
  }, [refresh, socket]);

  useEffect(() => {
    let isCancelled = false;

    async function loadReviews() {
      setIsLoading(true);
      setErrorMessage(null);

      try {
        const items = await loadBookingPages<StaffReviewBooking>(
          authenticatedRequest,
          "SUBMITTED,IN_REVIEW,APPROVED,REJECTED",
          () => isCancelled,
        );

        if (!isCancelled) {
          setBookings(items);
        }
      } catch (error) {
        if (!isCancelled) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : i18n.t("reviews.states.errorTitle", { ns: "reception" }),
          );
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }

    void loadReviews();

    return () => {
      isCancelled = true;
    };
  }, [authenticatedRequest, revision]);

  return {
    bookings,
    isLoading,
    errorMessage,
    refresh,
  };
}

