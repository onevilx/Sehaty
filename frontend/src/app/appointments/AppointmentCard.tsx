import { IdentityLabel } from "../../components/ui/IdentityAvatar";
import type { CareResource } from "../search/search-types";
import { usePatientTranslation } from "../../i18n/patient";
import type { PatientBooking } from "./types";
import AppointmentStatusBadge from "./AppointmentStatusBadge";
import {
  getBookingTypeLabel,
  getBookingStatusInfo,
  formatAppointmentDate,
} from "./appointment-presentation";
interface AppointmentCardProps {
  booking: PatientBooking;
  resource?: CareResource;
  isSelected: boolean;
  onSelect: (id: string) => void;
}
export default function AppointmentCard({
  booking,
  resource,
  isSelected,
  onSelect,
}: AppointmentCardProps) {
  const { text } = usePatientTranslation();

  return (
    <button
      className="patient-appointment-card"
      aria-pressed={isSelected}
      onClick={() => onSelect(booking.id)}
    >
      <div className="patient-card-heading">
        <div>
          <h2>
            <IdentityLabel
              name={resource?.name}
              src={resource?.avatarUrl}
              type={
                resource?.type ??
                (booking.type === "machine" ? "MACHINE" : "DOCTOR")
              }
            >
              {resource?.name || getBookingTypeLabel(booking)}
            </IdentityLabel>
          </h2>
          {resource?.name && <p>{getBookingTypeLabel(booking)}</p>}
        </div>
        <AppointmentStatusBadge status={booking.status} />
      </div>
      <p>
        {booking.slot ? (
          <time dateTime={booking.slot.startAt}>
            {formatAppointmentDate(booking.slot.startAt)}
          </time>
        ) : (
          text("No appointment time selected.")
        )}
      </p>
      <p className="patient-secondary">
        {getBookingStatusInfo(booking.status).message}
      </p>
      <div className="patient-card-footer">
        <span>
          …<bdi>{booking.id.slice(-8)}</bdi>
        </span>
        <span>{text("View details")}</span>
      </div>
    </button>
  );
}

