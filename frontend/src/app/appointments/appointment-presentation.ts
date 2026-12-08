import type { PatientBooking } from "./types";
import { patientText, patientLocale } from "../../i18n/patient";

export const APPOINTMENT_GROUPS = [
  { label: "All requests", statuses: null },
  { label: "Awaiting review", statuses: ["SUBMITTED", "IN_REVIEW"] },
  {
    label: "Approved & active",
    statuses: ["APPROVED", "IN_QUEUE", "IN_PROGRESS"],
  },
  { label: "Drafts", statuses: ["DRAFT"] },
  { label: "Completed", statuses: ["DONE"] },
  { label: "Rejected / Cancelled", statuses: ["REJECTED", "CANCELLED"] },
];

const BOOKING_STATUS_COPY: Record<
  string,
  { label: string; title: string; message: string }
> = {
  DRAFT: {
    label: "Draft",
    title: "Your request is saved as a draft.",
    message:
      "Choose an available time and prepare your documents before submitting.",
  },
  SUBMITTED: {
    label: "Awaiting review",
    title: "Your request is with Reception.",
    message:
      "Reception will review your request and let you know when it’s approved.",
  },
  IN_REVIEW: {
    label: "In review",
    title: "Reception is checking your request.",
    message: "Check your documents for any requested corrections.",
  },
  APPROVED: {
    label: "Approved",
    title: "Your visit has been approved.",
    message: "Reception will help you check in when you arrive.",
  },
  IN_QUEUE: {
    label: "Checked in",
    title: "You have checked in.",
    message: "Waiting for consultation.",
  },
  IN_PROGRESS: {
    label: "In consultation",
    title: "Your consultation is in progress.",
    message: "Your care team is handling your visit.",
  },
  DONE: {
    label: "Completed",
    title: "Your visit is complete.",
    message:
      "Your appointment information and documents remain available here.",
  },
  REJECTED: {
    label: "Rejected",
    title: "This request was rejected.",
    message: "Contact Reception if you need more information.",
  },
  CANCELLED: {
    label: "Cancelled",
    title: "This appointment was cancelled.",
    message: "Your saved information and documents remain available.",
  },
};

export function getBookingStatusInfo(status: string) {
  const info = BOOKING_STATUS_COPY[status] ?? {
    label: status,
    title: "Appointment details",
    message: "Contact Reception for information about this status.",
  };
  return {
    label: patientText(info.label),
    title: patientText(info.title),
    message: patientText(info.message),
  };
}

export function getBookingTypeLabel(booking: PatientBooking) {
  return booking.type === "consultation"
    ? patientText("Doctor consultation")
    : booking.type === "machine"
      ? patientText("Medical machine appointment")
      : booking.type;
}

export function formatAppointmentDate(value: string): string {
  return new Intl.DateTimeFormat(patientLocale(), {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

