import { useEffect, useState, useCallback } from "react";

import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import i18n from "../../i18n";

export interface StaffBookingDocument {
  id: string;
  docType: string;
  fileName: string;
  mimeType: string;
  status: string;
  correctionReason: string | null;
  reviewVersion: number;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface StaffBookingReview {
  booking: {
    id: string;
    patientId: string;
    resourceId: string;
    slotId: string | null;
    type: string;
    reason: string | null;
    rejectionReason: string | null;
    status: string;
    createdAt: string;
  };
  patient: {
    id: string;
    fullName: string;
    avatarUrl?: string | null;
  } | null;
  resource: {
    id: string;
    clinicId: string;
    name: string;
    avatarUrl?: string | null;
    type: string;
  };
  slot: {
    id: string;
    resourceId: string;
    startAt: string;
    endAt: string;
    status: string;
  } | null;
  documents: StaffBookingDocument[];
}

export function useBookingReview(bookingId: string | undefined) {
  const authenticatedRequest = useAuthenticatedRequest();
  const [review, setReview] = useState<StaffBookingReview | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);

  const refreshReview = useCallback(() => {
    setRefreshVersion((currentVersion) => currentVersion + 1);
  }, []);

  useEffect(() => {
    let isCancelled = false;

    async function loadReview() {
      if (!bookingId) {
        setReview(null);
        setErrorMessage(
          i18n.t("bookingReview.errors.bookingIdRequired", { ns: "reception" }),
        );
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setErrorMessage(null);

      try {
        const response = await authenticatedRequest<StaffBookingReview>(
          `/booking/${bookingId}/staff`,
        );

        if (!isCancelled) {
          setReview(response);
        }
      } catch (error) {
        if (!isCancelled) {
          setReview(null);
          setErrorMessage(
            error instanceof Error
              ? error.message
              : i18n.t("bookingReview.errors.loadReview", { ns: "reception" }),
          );
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }

    void loadReview();

    return () => {
      isCancelled = true;
    };
  }, [authenticatedRequest, bookingId, refreshVersion]);

  return {
    review,
    isLoading,
    errorMessage,
    refreshReview,
  };
}

