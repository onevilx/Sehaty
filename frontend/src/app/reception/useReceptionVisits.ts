import { useCallback, useEffect, useState } from "react";

import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import i18n from "../../i18n";
import type {
  ReceptionVisit,
  ReceptionVisitDetails,
  ReceptionVisitPage,
} from "./visits-types";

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
  const [visits, setVisits] = useState<ReceptionVisit[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [checkingInId, setCheckingInId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const response = await authenticatedRequest<ReceptionVisitPage>(
        `/booking?status=${STAFF_STATUSES}&page=1&pageSize=100`,
      );
      setVisits(response.items);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : i18n.t("visits.states.appointmentsError", { ns: "reception" }),
      );
    } finally {
      setIsLoading(false);
    }
  }, [authenticatedRequest]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const loadDetails = useCallback(
    (bookingId: string) =>
      authenticatedRequest<ReceptionVisitDetails>(
        `/booking/${bookingId}/staff`,
      ),
    [authenticatedRequest],
  );

  const checkIn = useCallback(
    async (bookingId: string) => {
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
    [authenticatedRequest, refresh],
  );

  return {
    visits,
    isLoading,
    errorMessage,
    checkingInId,
    actionError,
    refresh,
    loadDetails,
    checkIn,
  };
}
