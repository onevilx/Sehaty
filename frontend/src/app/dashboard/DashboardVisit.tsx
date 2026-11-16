import { usePatientTranslation } from "../../i18n/patient";
import { Link } from "react-router";
import { AppCard } from "../../components/ui/AppCard";
import { SButtonLink } from "../../components/ui/SButton";
import clinicIcon from "../../assets/dashboard/clinic.svg";
import checkIcon from "../../assets/dashboard/check.svg";
import queueIcon from "../../assets/dashboard/queue.svg";
import AppointmentStatusBadge from "../appointments/AppointmentStatusBadge";
import {
  formatAppointmentDate,
  getBookingStatusInfo,
  getBookingTypeLabel,
} from "../appointments/appointment-presentation";
import type { PatientBooking, PatientDocument } from "../appointments/types";
import { appointmentDetailsPath } from "./dashboard-bookings";
import { useDashboardClinic } from "./useDashboardClinic";
import DashboardVisitDocuments from "./DashboardVisitDocuments";

interface DashboardVisitProps {
  booking: PatientBooking;
  resourceName: string | undefined;
  documents: PatientDocument[] | undefined;
  documentsLoading: boolean;
}

export default function DashboardVisit({
  booking,
  resourceName,
  documents,
  documentsLoading,
}: DashboardVisitProps) {
  const { text, locale } = usePatientTranslation();

  const clinic = useDashboardClinic(booking.resourceId);
  const statusInfo = getBookingStatusInfo(booking.status);
  const reviewing =
    booking.status === "SUBMITTED" || booking.status === "IN_REVIEW";
  const checkedIn =
    booking.status === "IN_QUEUE" || booking.status === "IN_PROGRESS";

  return (
    <AppCard
      style={{
        borderRadius: "20px",
        border: "1px solid var(--patient-border)",
        padding: "var(--home-card-padding, 28px)",
      }}
    >
      <article
        className="patient-home-visit"
        aria-label={text("Your next visit")}
      >
        <header className="patient-home-section-heading">
          <p className="patient-secondary">{text("Your visit request")}</p>
          <AppointmentStatusBadge status={booking.status} />
        </header>
        <div className="patient-home-visit-grid">
          <div className="patient-home-section">
            <h2>{getBookingTypeLabel(booking)}</h2>
            <div className="patient-home-resource">
              {resourceName && (
                <span
                  className="patient-home-resource-initials"
                  aria-hidden="true"
                >
                  {resourceName
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((part) => part[0])
                    .join("")}
                </span>
              )}
              <p>
                {resourceName ||
                  text("Resource details are available in your appointment.")}
              </p>
            </div>
            {booking.slot && (
              <div className="patient-home-time">
                <strong>
                  {new Intl.DateTimeFormat(locale, {
                    hour: "2-digit",
                    minute: "2-digit",
                    hourCycle: "h23",
                  }).format(new Date(booking.slot.startAt))}
                </strong>
                <div>
                  <p className="patient-secondary">
                    {text("Requested date & time")}
                  </p>
                  <time dateTime={booking.slot.startAt}>
                    {formatAppointmentDate(booking.slot.startAt)}
                  </time>
                </div>
              </div>
            )}
            <div className="patient-home-location">
              <img src={clinicIcon} width="20" height="20" alt="" />
              <p className="patient-secondary">
                {clinic
                  ? [clinic.name, clinic.address].filter(Boolean).join(" · ")
                  : text("Open visit details for location information.")}
              </p>
            </div>
          </div>
          <aside
            className="patient-home-progress"
            aria-label={text("Visit status")}
          >
            <h3>{statusInfo.title}</h3>
            <p className="patient-secondary">{statusInfo.message}</p>
            {reviewing && (
              <div className="patient-home-review-progress">
                <span>
                  <img src={checkIcon} width="18" height="18" alt="" />
                  {text("Request sent")}
                </span>
                <span>
                  {booking.status === "IN_REVIEW"
                    ? text("In review")
                    : text("Waiting for reception")}
                </span>
              </div>
            )}
          </aside>
        </div>
        <SButtonLink
          className="patient-home-visit-link"
          style={{ borderRadius: "12px", minHeight: "52px" }}
          to={appointmentDetailsPath(booking.id)}
        >
          {text("View visit details")}
        </SButtonLink>
        <div className="patient-home-divider" />
        <header className="patient-home-section-heading">
          <h3>{text("Updates for this request")}</h3>
          <small className="patient-reference">
            {text("Request …")}
            <bdi>{booking.id.slice(-8)}</bdi>
          </small>
        </header>
        <DashboardVisitDocuments
          bookingId={booking.id}
          bookingStatus={booking.status}
          documents={documents}
          loading={documentsLoading}
        />
        <div className="patient-home-divider" />
        <div className="patient-home-location">
          <img src={queueIcon} width="20" height="20" alt="" />
          {checkedIn ? (
            <Link to={`/queue?bookingId=${encodeURIComponent(booking.id)}`}>
              {text("Open live queue")}
            </Link>
          ) : (
            <p className="patient-secondary">
              {text("Follow your turn after check-in.")}
            </p>
          )}
        </div>
      </article>
    </AppCard>
  );
}
