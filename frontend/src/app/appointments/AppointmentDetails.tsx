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
  resourceName?: string;
  onBack: () => void;
  onRefresh: () => void;
}

export default function AppointmentDetails({
  booking,
  resourceName,
  onBack,
  onRefresh,
}: AppointmentDetailsProps) {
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
        aria-label="Selected appointment details"
        key={booking.id}
      >
        <button className="patient-mobile-back" onClick={onBack}>
          ← Back to appointments
        </button>
        <AppointmentStatusBadge status={booking.status} />
        <h2>{getBookingStatusInfo(booking.status).title}</h2>
        <p className="patient-secondary">
          {getBookingStatusInfo(booking.status).message}
        </p>
        <h3>{resourceName || getBookingTypeLabel(booking)}</h3>
        <div className="patient-info-box">
          <p className="patient-secondary">Requested time</p>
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
            <p>No appointment time selected.</p>
          )}
          <p className="patient-secondary">
            Reception can help with location details.
          </p>
        </div>
        <h3>Booking reason</h3>
        <p>{booking.reason || "No booking reason provided."}</p>
        <p className="patient-reference">Booking reference: {booking.id}</p>
        {booking.status === "DRAFT" && (
          <a
            className="patient-document-link"
            href={`/book?resourceId=${encodeURIComponent(booking.resourceId)}&bookingId=${encodeURIComponent(booking.id)}`}
          >
            Continue this draft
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
