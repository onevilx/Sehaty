import type { PatientBooking } from "../appointments/types";
import { patientText } from "../../i18n/patient";

const ACTIVE_STATUSES = [
  "SUBMITTED",
  "IN_REVIEW",
  "APPROVED",
  "IN_QUEUE",
  "IN_PROGRESS",
];

export function getPatientGreeting(now: number) {
  const hour = new Date(now).getHours();
  if (hour < 12) return patientText("Good morning");
  if (hour < 18) return patientText("Good afternoon");
  return patientText("Good evening");
}

function appointmentStart(booking: PatientBooking) {
  return booking.slot ? Date.parse(booking.slot.startAt) : NaN;
}

function isCurrentVisit(booking: PatientBooking) {
  return booking.status === "IN_QUEUE" || booking.status === "IN_PROGRESS";
}

/** Presentation ordering only: this never changes a Booking or Slot status. */
export function selectDashboardBookings(
  bookings: PatientBooking[],
  now: number,
) {
  const upcoming = bookings
    .filter((booking) => {
      if (!ACTIVE_STATUSES.includes(booking.status)) return false;
      if (!Number.isFinite(appointmentStart(booking))) return false;
      return isCurrentVisit(booking) || Date.parse(booking.slot!.endAt) > now;
    })
    .sort((a, b) => {
      // A checked-in or ongoing visit takes priority over a future request.
      const currentFirst =
        Number(isCurrentVisit(b)) - Number(isCurrentVisit(a));
      return currentFirst || appointmentStart(a) - appointmentStart(b);
    });

  const drafts = bookings
    .filter((booking) => booking.status === "DRAFT")
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const completed = bookings
    .filter((booking) => booking.status === "DONE")
    .sort(
      (a, b) =>
        (appointmentStart(b) || Date.parse(b.createdAt)) -
        (appointmentStart(a) || Date.parse(a.createdAt)),
    );

  return {
    nextVisit: upcoming[0] ?? null,
    otherVisits: upcoming.slice(1),
    drafts,
    completed,
  };
}

export function appointmentDetailsPath(bookingId: string) {
  return `/appointments?bookingId=${encodeURIComponent(bookingId)}`;
}

export function continueDraftPath(booking: PatientBooking) {
  return `/book?resourceId=${encodeURIComponent(booking.resourceId)}&bookingId=${encodeURIComponent(booking.id)}`;
}
