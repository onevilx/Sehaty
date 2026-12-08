import { usePatientTranslation } from "../../i18n/patient";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { getBookingStatusInfo } from "./appointment-presentation";

interface AppointmentStatusBadgeProps {
  status: string;
}

export default function AppointmentStatusBadge({
  status,
}: AppointmentStatusBadgeProps) {
  usePatientTranslation();

  const awaitingReview = status === "SUBMITTED" || status === "IN_REVIEW";
  return (
    <StatusBadge
      status={status}
      label={getBookingStatusInfo(status).label}
      style={{
        background: awaitingReview
          ? "var(--patient-attention-surface)"
          : "var(--patient-calm)",
        color: awaitingReview
          ? "var(--patient-attention-text)"
          : "var(--patient-brand)",
        borderRadius: "8px",
        padding: "8px 12px",
        textTransform: "none",
        fontSize: "15px",
        lineHeight: "22px",
        fontWeight: 500,
        letterSpacing: 0,
      }}
    />
  );
}

