import { useCallback, useEffect, useState } from "react";

import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import i18n from "../../i18n";
import { loadBookingPages } from "./loadBookingPages";

export interface StaffReviewBooking {
  id: string;
  patientId: string;
  resourceId: string;
  slotId: string;
  type: string;
  status: "SUBMITTED" | "IN_REVIEW" | "APPROVED" | "REJECTED";
  createdAt: string;
  patientName: string | null;
  resourceName: string | null;
  slotStartAt: string | null;
  documents: Array<{
    docType: string;
    status: string;
    correctionReason: string | null;
  }>;
}

export function useReceptionReviews() {
  const authenticatedRequest = useAuthenticatedRequest();

  const [bookings, setBookings] = useState<StaffReviewBooking[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((current) => current + 1), []);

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
