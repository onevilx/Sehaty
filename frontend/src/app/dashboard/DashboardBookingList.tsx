import { IdentityLabel } from "../../components/ui/IdentityAvatar";
import type { CareResource } from "../search/search-types";
import { CalendarDays } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import { usePatientTranslation } from "../../i18n/patient";
import { Link } from "react-router";
import AppointmentStatusBadge from "../appointments/AppointmentStatusBadge";
import {
  formatAppointmentDate,
  getBookingTypeLabel,
} from "../appointments/appointment-presentation";
import type { PatientBooking } from "../appointments/types";
import {
  appointmentDetailsPath,
  continueDraftPath,
} from "./dashboard-bookings";

interface DashboardBookingListProps {
  title: string;
  bookings: PatientBooking[];
  resources: Record<string, CareResource>;
  emptyMessage: string;
}

export default function DashboardBookingList({
  title,
  bookings,
  resources,
  emptyMessage,
}: DashboardBookingListProps) {
  const { text, locale } = usePatientTranslation();

  return (
    <section className="patient-home-section" aria-label={title}>
      <header className="patient-home-section-heading">
        <h2>{title}</h2>
        <Link to="/appointments">{text("View all appointments")}</Link>
      </header>
      {bookings.length === 0 ? (
        <EmptyState density="compact" title={text(emptyMessage)} icon={<CalendarDays />} />
      ) : (
        <ul className="patient-home-list">
          {bookings.slice(0, 3).map((booking) => (
            <li className="patient-home-row" key={booking.id}>
              {booking.slot && (
                <time
                  className="patient-home-date-marker"
                  dateTime={booking.slot.startAt}
                >
                  <strong>
                    {new Intl.DateTimeFormat(locale, {
                      day: "numeric",
                    }).format(new Date(booking.slot.startAt))}
                  </strong>
                  <span>
                    {new Intl.DateTimeFormat(locale, {
                      month: "short",
                    }).format(new Date(booking.slot.startAt))}
                  </span>
                </time>
              )}
              <div className="patient-home-row-details">
                <h3>
                  <IdentityLabel
                    name={resources[booking.resourceId]?.name}
                    src={resources[booking.resourceId]?.avatarUrl}
                    type={
                      resources[booking.resourceId]?.type ??
                      (booking.type === "machine" ? "MACHINE" : "DOCTOR")
                    }
                  >
                    {resources[booking.resourceId]?.name ||
                      getBookingTypeLabel(booking)}
                  </IdentityLabel>
                </h3>
                <p className="patient-secondary">
                  {getBookingTypeLabel(booking)}
                </p>
                <p>
                  {booking.slot
                    ? formatAppointmentDate(booking.slot.startAt)
                    : text("No appointment time selected.")}
                </p>
              </div>
              <AppointmentStatusBadge status={booking.status} />
              <Link
                to={
                  booking.status === "DRAFT"
                    ? continueDraftPath(booking)
                    : appointmentDetailsPath(booking.id)
                }
              >
                {booking.status === "DRAFT"
                  ? text("Continue draft")
                  : text("View details")}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

