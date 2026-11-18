import { useEffect, useState } from "react";

import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import i18n from "../../i18n";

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

interface StaffReviewPage {
  items: StaffReviewBooking[];
  total: number;
  page: number;
  pageSize: number;
}

export function useReceptionReviews() {
  const authenticatedRequest = useAuthenticatedRequest();

  const [bookings, setBookings] = useState<StaffReviewBooking[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let isCancelled = false;

    async function loadReviews() {
      setIsLoading(true);
      setErrorMessage(null);

      try {
        const response = await authenticatedRequest<StaffReviewPage>(
          "/booking?status=SUBMITTED,IN_REVIEW,APPROVED,REJECTED&page=1&pageSize=100",
        );

        if (!isCancelled) {
          setBookings(response.items);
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
  }, [authenticatedRequest]);

  return {
    bookings,
    isLoading,
    errorMessage,
  };
}
