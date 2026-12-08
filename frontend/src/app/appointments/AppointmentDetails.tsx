import { IdentityLabel } from "../../components/ui/IdentityAvatar";
import type { CareResource } from "../search/search-types";
import { usePatientTranslation } from "../../i18n/patient";
import type { PatientBooking } from "./types";
import { AppCard } from "../../components/ui/AppCard";
import AppointmentStatusBadge from "./AppointmentStatusBadge";
import AppointmentDocuments from "./AppointmentDocuments";
import AppointmentCancellation from "./AppointmentCancellation";
import {
  getBookingTypeLabel,
  getBookingStatusInfo,
  formatAppointmentDate,
} from "./appointment-presentation";
interface AppointmentDetailsProps {
  booking: PatientBooking;
  resource?: CareResource;
  onBack: () => void;
  onRefresh: () => void;
}

export default function AppointmentDetails({
  booking,
  resource,
  onBack,
  onRefresh,
}: AppointmentDetailsProps) {
  const { text } = usePatientTranslation();

  return (
    <AppCard
      style={{
        padding: 0,
        background: "var(--patient-surface)",
        borderRadius: "20px",
        border: "1px solid var(--patient-border)",
        minWidth: 0,
      }}
    >
      <aside
        className="patient-detail"
        aria-label={text("Selected appointment details")}
        key={booking.id}
      >
        <button className="patient-mobile-back" onClick={onBack}>
          {text("← Back to appointments")}
        </button>
        <AppointmentStatusBadge status={booking.status} />
        <h2>{getBookingStatusInfo(booking.status).title}</h2>
        <p className="patient-secondary">
          {getBookingStatusInfo(booking.status).message}
        </p>
        {booking.status === "REJECTED" && (
          <section
            className="patient-info-box patient-rejection-explanation"
            aria-label={text("Rejection explanation")}
          >
            <h3>{text("Rejection explanation")}</h3>
            <p dir="auto">
              {booking.rejectionReason ||
                text(
                  "No rejection explanation was recorded. Contact reception for more information.",
                )}
            </p>
          </section>
        )}
        <h3>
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
        </h3>
        <div className="patient-info-box">
          <p className="patient-secondary">{text("Requested time")}</p>
          {booking.slot ? (
            <p>
              <time dateTime={booking.slot.startAt}>
                {formatAppointmentDate(booking.slot.startAt)}
              </time>{" "}
              –{" "}
              <time dateTime={booking.slot.endAt}>
                {formatAppointmentDate(booking.slot.endAt)}
              </time>
            </p>
          ) : (
            <p>{text("No appointment time selected.")}</p>
          )}
          <p className="patient-secondary">
            {text("Reception can help with location details.")}
          </p>
        </div>
        <h3>{text("Booking reason")}</h3>
        <p>{booking.reason || text("No booking reason provided.")}</p>
        <p className="patient-reference">
          {text("Booking reference:")} <bdi>{booking.id}</bdi>
        </p>
        {booking.status === "DRAFT" && (
          <a
            className="patient-document-link"
            href={`/book?resourceId=${encodeURIComponent(booking.resourceId)}&bookingId=${encodeURIComponent(booking.id)}`}
          >
            {text("Continue this draft")}
          </a>
        )}
        <AppointmentDocuments
          bookingId={booking.id}
          bookingStatus={booking.status}
        />
        <AppointmentCancellation booking={booking} onRefresh={onRefresh} />
      </aside>
    </AppCard>
  );
}

