import { StatusBadge } from "../../components/ui/StatusBadge";
import { getBookingStatusInfo } from "./appointment-presentation";

interface AppointmentStatusBadgeProps {
  status: string;
}

export default function AppointmentStatusBadge({
  status,
}: AppointmentStatusBadgeProps) {
  return (
    <StatusBadge
      status={status}
      label={getBookingStatusInfo(status).label}
      style={{
        background:
          status === "APPROVED"
            ? "var(--patient-highlight)"
            : "var(--patient-calm)",
        color: "var(--patient-brand)",
        borderRadius: "8px",
        padding: "6px 10px",
        textTransform: "none",
        fontSize: "14px",
        fontWeight: 500,
        letterSpacing: 0,
      }}
    />
  );
}
