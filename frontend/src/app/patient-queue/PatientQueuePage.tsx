import { Link, useSearchParams } from "react-router";
import { useAuth } from "../../auth/AuthContext";
import { usePatientTranslation } from "../../i18n/patient";
import { SButton } from "../../components/ui/SButton";
import { usePatientBookings } from "../appointments/usePatientBookings";
import {
  formatAppointmentDate,
  getBookingStatusInfo,
  getBookingTypeLabel,
} from "../appointments/appointment-presentation";
import PatientQueueCard from "./PatientQueueCard";
import "./patient-queue.css";

export default function PatientQueuePage() {
  const { user } = useAuth();
  // Clear cached appointment/queue state when the authenticated patient changes.
  return <PatientQueueWorkspace key={user?.id} />;
}

function PatientQueueWorkspace() {
  const { text, locale } = usePatientTranslation();
  const [params, setParams] = useSearchParams();
  const { bookings, resourceNames, loading, error, refresh } =
    usePatientBookings();
  const requestedId = params.get("bookingId");
  const candidates = bookings.filter((booking) =>
    ["IN_QUEUE", "IN_PROGRESS", "APPROVED"].includes(booking.status),
  );
  const defaultBooking =
    candidates.find((booking) =>
      ["IN_QUEUE", "IN_PROGRESS"].includes(booking.status),
    ) || candidates[0];
  const booking = requestedId
    ? bookings.find((item) => item.id === requestedId)
    : defaultBooking;

  return (
    <section
      className="patient-queue-page"
      dir={locale.startsWith("ar") ? "rtl" : "ltr"}
      aria-labelledby="patient-queue-title"
    >
      <header>
        <h1 id="patient-queue-title">{text("Live queue")}</h1>
        <p>{text("Follow your own visit after Reception checks you in.")}</p>
      </header>
      {loading ? (
        <p role="status">{text("Loading your appointments…")}</p>
      ) : error ? (
        <div role="alert" className="patient-queue-card">
          <p>{text("Your appointments could not be loaded.")}</p>
          <SButton onClick={refresh}>{text("Try again")}</SButton>
        </div>
      ) : !booking ? (
        <div className="patient-queue-card">
          <h2>
            {text(
              requestedId
                ? "Appointment unavailable"
                : "No active queue to show yet.",
            )}
          </h2>
          <p>
            {text(
              requestedId
                ? "Choose one of your appointments to view its status."
                : "Your queue appears after Reception approves your visit and checks you in.",
            )}
          </p>
          <Link to="/appointments">{text("My appointments")}</Link>
        </div>
      ) : (
        <>
          <div className="patient-queue-context">
            <label htmlFor="patient-queue-booking">{text("Appointment")}</label>
            <select
              id="patient-queue-booking"
              value={booking.id}
              onChange={(event) => setParams({ bookingId: event.target.value })}
            >
              {bookings
                .filter(
                  (item) =>
                    item.id === booking.id ||
                    ["IN_QUEUE", "IN_PROGRESS", "APPROVED"].includes(
                      item.status,
                    ),
                )
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {resourceNames[item.resourceId] ||
                      getBookingTypeLabel(item)}{" "}
                    —{" "}
                    {item.slot
                      ? formatAppointmentDate(item.slot.startAt)
                      : getBookingStatusInfo(item.status).label}
                  </option>
                ))}
            </select>
            <p>
              <bdi>
                {resourceNames[booking.resourceId] ||
                  getBookingTypeLabel(booking)}
              </bdi>
            </p>
            {booking.slot && (
              <time dateTime={booking.slot.startAt}>
                {formatAppointmentDate(booking.slot.startAt)}
              </time>
            )}
          </div>
          <PatientQueueCard key={booking.id} booking={booking} />
        </>
      )}
    </section>
  );
}
