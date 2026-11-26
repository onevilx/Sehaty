import { CalendarDays } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import { usePatientTranslation, patientMessage } from "../../i18n/patient";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { InlineState } from "../../components/ui/InlineState";
import { usePatientMobileRefresh } from "../../components/layout/patient-mobile-refresh";
import { usePatientBookings } from "./usePatientBookings";
import { APPOINTMENT_GROUPS } from "./appointment-presentation";
import AppointmentCard from "./AppointmentCard";
import AppointmentDetails from "./AppointmentDetails";
import MyDocuments from "./MyDocuments";
import { RefreshButton } from "../../components/ui/RefreshButton";
import { VisitSummariesPage } from "../doctor/VisitSummaryPage";
import { PatientAppointmentTabs } from "./PatientAppointmentTabs";
import "./appointments.css";

interface AppointmentsPageProps {
  initialTab?: "appointments" | "documents" | "visits";
}

export default function AppointmentsPage({
  initialTab = "appointments",
}: AppointmentsPageProps) {
  const { text } = usePatientTranslation();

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
  const [summariesRevision, setSummariesRevision] = useState(0);
  const { t, i18n } = useTranslation();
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
  function refreshCurrentTab() {
    if (tab === "visits") {
      setSummariesRevision((revision) => revision + 1);
    } else {
      refresh();
    }
  }
  const refreshLoading = tab !== "visits" && loading;
  usePatientMobileRefresh(tab === "visits" ? null : refreshCurrentTab, refreshLoading);

  function renderContent() {
    // Summaries have their own request, loading state and retry action.
    if (tab === "visits")
      return <VisitSummariesPage key={summariesRevision} />;
    if (loading)
      return (
        <div role="status">
          <InlineState type="loading" title={text("Loading appointments…")} />
        </div>
      );
    if (error)
      return (
        <div role="alert">
          <InlineState
            type="error"
            title={text("Could not load appointments")}
            message={patientMessage(error)}
            action={{
              label: text("Try again"),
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
        <EmptyState
          icon={<CalendarDays />}
          action={{ label: text("Find Care"), to: "/search" }}
          title={text("No appointments yet")}
          message={text("Your bookings and saved drafts will appear here.")}
        />
      );
    return (
      <>
        <div
          className="patient-filters patient-desktop-filters"
          role="group"
          aria-label={text("Filter appointments")}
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
              {text(category.label)} ·{" "}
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
        <label className="patient-mobile-category">
          <span className="shell-sr-only">{text("Filter appointments")}</span>
          <select
            value={group}
            onChange={(event) => {
              setGroup(Number(event.target.value));
              setMobileDetail(false);
            }}
          >
            {APPOINTMENT_GROUPS.map((category, index) => (
              <option key={category.label} value={index}>
                {text(category.label)} ·{" "}
                {
                  bookings.filter(
                    (booking) =>
                      !category.statuses ||
                      category.statuses.includes(booking.status),
                  ).length
                }
              </option>
            ))}
          </select>
        </label>
        {visible.length === 0 ? (
          <InlineState
            type="empty"
            icon={<CalendarDays />}
            action={{ label: text("Clear filters"), onClick: () => setGroup(0) }}
            title={text("No appointments in this category")}
            message={text(
              "Choose another category to see your other requests.",
            )}
          />
        ) : (
          <div
            className={`patient-workspace ${mobileDetail ? "patient-show-detail" : ""}`}
          >
            <ul
              className="patient-appointment-list"
              aria-label={text("Your appointments")}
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
      className={`patient-appointments patient-appointments-page${tab === "visits" ? " patient-summaries-page" : ""}`}
      aria-labelledby="appointments-heading"
      dir={i18n.dir()}
    >
      <header className="patient-page-heading">
        <h1 id="appointments-heading">{tab === "visits" ? t("visitSummaries.title") : text("My appointments")}</h1>
        <RefreshButton
          className="patient-refresh-button patient-desktop-refresh"
          loading={refreshLoading}
          aria-label={text("Refresh")}
          title={text("Refresh")}
          onClick={refreshCurrentTab}
        />
        <p>{tab === "visits" ? t("visitSummaries.subtitle") : text("Your requests, visits and documents, together.")}</p>
        {tab !== "visits" && <Link className="patient-book-appointment" to="/search">
          {text("Book appointment")}
        </Link>}
      </header>
      {tab !== "visits" && <p className="patient-timezone">
        {text("Times shown in")}{" "}
        {Intl.DateTimeFormat().resolvedOptions().timeZone}.
      </p>}
      <PatientAppointmentTabs active={tab} onChange={(next) => { setTab(next); setMobileDetail(false); }} />
      {renderContent()}
    </section>
  );
}
