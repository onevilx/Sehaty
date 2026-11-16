export interface PatientQueueStatus {
  bookingId: string;
  status: "NOT_CHECKED_IN" | "WAITING" | "CALLED" | "IN_PROGRESS" | "DONE";
  currentRank: number | null;
  peopleAhead: number | null;
  estimatedMinutes: number | null;
}

export type QueueConnection = "connected" | "reconnecting" | "disconnected";

/** Reject unexpected socket/HTTP data instead of displaying another booking. */
export function isPatientQueueStatus(
  value: unknown,
  bookingId: string,
): value is PatientQueueStatus {
  if (!value || typeof value !== "object") return false;
  const status = value as PatientQueueStatus;
  const statuses = [
    "NOT_CHECKED_IN",
    "WAITING",
    "CALLED",
    "IN_PROGRESS",
    "DONE",
  ];
  const nonNegative = (number: unknown) =>
    number === null ||
    (typeof number === "number" && Number.isSafeInteger(number) && number >= 0);
  if (status.bookingId !== bookingId || !statuses.includes(status.status))
    return false;
  if (
    ![status.currentRank, status.peopleAhead, status.estimatedMinutes].every(
      nonNegative,
    )
  )
    return false;
  if (status.status === "WAITING") {
    return (
      status.currentRank !== null &&
      status.currentRank > 0 &&
      status.peopleAhead !== null &&
      status.estimatedMinutes !== null
    );
  }
  return true;
}
