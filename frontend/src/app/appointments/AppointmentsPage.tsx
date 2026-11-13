import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { InlineState } from "../../components/ui/InlineState";
import { SButton } from "../../components/ui/SButton";
import { usePatientBookings } from "./usePatientBookings";
import { APPOINTMENT_GROUPS } from "./appointment-presentation";
import AppointmentCard from "./AppointmentCard";
import AppointmentDetails from "./AppointmentDetails";
import MyDocuments from "./MyDocuments";
import "./appointments.css";

interface AppointmentsPageProps {
  initialTab?: "appointments" | "documents";
}

export default function AppointmentsPage({
  initialTab = "appointments",
}: AppointmentsPageProps) {
  const { bookings, resourceNames, loading, error, refresh } =
    usePatientBookings();
  const [group, setGroup] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    new URLSearchParams(window.location.search).get("bookingId"),
  );
  const [mobileDetail, setMobileDetail] = useState(() =>
    new URLSearchParams(window.location.search).has("bookingId"),
  );
  const [tab, setTab] = useState(initialTab);
  const { i18n } = useTranslation();
  const visible = bookings.filter(
    (booking) =>
      !APPOINTMENT_GROUPS[group].statuses ||
      APPOINTMENT_GROUPS[group].statuses?.includes(booking.status),
  );
  const selected =
    visible.find((booking) => booking.id === selectedId) ?? visible[0];
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);
  function renderContent() {
    if (loading)
      return (
        <div role="status">
          <InlineState type="loading" title="Loading appointments…" />
        </div>
      );
    if (error)
      return (
        <div role="alert">
          <InlineState
            type="error"
            title="Could not load appointments"
            message={error}
            action={{
              label: "Try again",
              onClick: refresh,
            }}
          />
        </div>
      );
    if (tab === "documents")
      return (
        <MyDocuments
          bookings={bookings}
          resourceNames={resourceNames}
          onOpenBooking={(id) => {
            setTab("appointments");
            setGroup(0);
            setSelectedId(id);
            setMobileDetail(true);
          }}
        />
      );
    if (bookings.length === 0)
      return (
        <InlineState
          type="empty"
          title="No appointments yet"
          message="Your bookings and saved drafts will appear here."
        />
      );
    return (
      <>
        <div
          className="patient-filters"
          role="group"
          aria-label="Filter appointments"
        >
          {APPOINTMENT_GROUPS.map((category, index) => (
            <button
              key={category.label}
              aria-pressed={group === index}
              onClick={() => {
                setGroup(index);
                setMobileDetail(false);
              }}
            >
              {category.label} ·{" "}
              {
                bookings.filter(
                  (booking) =>
                    !category.statuses ||
                    category.statuses.includes(booking.status),
                ).length
              }
            </button>
          ))}
        </div>
        {visible.length === 0 ? (
          <InlineState
            type="empty"
            title="No appointments in this category"
            message="Choose another category to see your other requests."
          />
        ) : (
          <div
            className={`patient-workspace ${mobileDetail ? "patient-show-detail" : ""}`}
          >
            <ul
              className="patient-appointment-list"
              aria-label="Your appointments"
            >
              {visible.map((booking) => (
                <li key={booking.id}>
                  <AppointmentCard
                    booking={booking}
                    resourceName={resourceNames[booking.resourceId]}
                    isSelected={selected?.id === booking.id}
                    onSelect={(id) => {
                      setSelectedId(id);
                      setMobileDetail(true);
                    }}
                  />
                </li>
              ))}
            </ul>
            {selected && (
              <AppointmentDetails
                key={selected.id}
                booking={selected}
                resourceName={resourceNames[selected.resourceId]}
                onBack={() => setMobileDetail(false)}
                onRefresh={refresh}
              />
            )}
          </div>
        )}
      </>
    );
  }
  return (
    <section
      className="patient-appointments"
      aria-labelledby="appointments-heading"
      dir={i18n.dir()}
    >
      <header className="patient-page-heading">
        <div>
          <h1 id="appointments-heading">My appointments</h1>
          <p>Your requests, visits and documents, together.</p>
        </div>
        <div className="patient-file-actions">
          <a className="patient-book-appointment" href="/book">
            Book appointment
          </a>
          <SButton
            className="patient-button"
            variant="secondary"
            disabled={loading}
            onClick={refresh}
          >
            Refresh
          </SButton>
        </div>
      </header>
      <p className="patient-timezone">
        Times shown in {Intl.DateTimeFormat().resolvedOptions().timeZone}.
      </p>
      <nav className="patient-main-tabs" aria-label="Appointment pages">
        <button
          aria-pressed={tab === "appointments"}
          onClick={() => setTab("appointments")}
        >
          My Appointments
        </button>
        <button
          aria-pressed={tab === "documents"}
          onClick={() => setTab("documents")}
        >
          My Documents
        </button>
      </nav>
      {renderContent()}
    </section>
  );
}
