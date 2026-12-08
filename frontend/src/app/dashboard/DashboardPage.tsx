import { IdentityLabel } from "../../components/ui/IdentityAvatar";
import { CalendarDays } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import { usePatientTranslation, patientMessage } from "../../i18n/patient";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../auth/AuthContext";
import { InlineState } from "../../components/ui/InlineState";
import { RefreshButton } from "../../components/ui/RefreshButton";
import { usePatientMobileRefresh } from "../../components/layout/patient-mobile-refresh";
import searchIcon from "../../assets/dashboard/search.svg";
import { usePatientBookings } from "../appointments/usePatientBookings";
import { useMyDocuments } from "../appointments/useMyDocuments";
import {
  getPatientGreeting,
  selectDashboardBookings,
} from "./dashboard-bookings";
import DashboardBookingList from "./DashboardBookingList";
import DashboardDocuments from "./DashboardDocuments";
import DashboardVisit from "./DashboardVisit";
import { CircleDashboardPreview } from "../../circle/CircleDashboardPreview";
import "../appointments/appointments.css";
import "./dashboard.css";

export default function DashboardPage() {
  const { text } = usePatientTranslation();

  const { user } = useAuth();
  const { i18n } = useTranslation();
  const { bookings, resources, loading, error, refresh } = usePatientBookings();
  const [now, setNow] = useState(Date.now);
  const { nextVisit, otherVisits, drafts, completed } = selectDashboardBookings(
    bookings,
    now,
  );

  const documentBookings = useMemo(
    () =>
      bookings.filter(
        (booking) =>
          booking.status === "IN_REVIEW" || booking.id === nextVisit?.id,
      ),
    [bookings, nextVisit?.id],
  );
  const documents = useMyDocuments(documentBookings);
  const nextVisitDocuments = documents.results.find(
    ({ booking }) => booking.id === nextVisit?.id,
  )?.documents;

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  function refreshDashboard() {
    refresh();
    documents.refresh();
    setNow(Date.now());
  }
  usePatientMobileRefresh(refreshDashboard, loading);

  return (
    <section
      className="patient-appointments patient-home"
      aria-labelledby="patient-home-heading"
      dir={i18n.dir()}
    >
      <header className="patient-home-heading">
        <div>
          <h1 id="patient-home-heading">
            {user?.full_name ? (
              <IdentityLabel
                name={user.full_name}
                src={user.avatar_url}
                size={40}
              >
                {text("{{greeting}}, {{name}}.", {
                  greeting: getPatientGreeting(now),
                  name: user.full_name.split(" ")[0],
                })}
              </IdentityLabel>
            ) : (
              getPatientGreeting(now)
            )}
          </h1>
          <p className="patient-secondary">
            {text("Your care, with a clearer next step.")}
          </p>
        </div>
        <Link className="patient-home-search" to="/search">
          <img src={searchIcon} width="15.5" height="15.5" alt="" />
          {text("Search for care, a doctor or a service")}
        </Link>
      </header>
      <div className="patient-home-toolbar">
        <p className="patient-secondary">
          {text("Times shown in")}{" "}
          {Intl.DateTimeFormat().resolvedOptions().timeZone}.
        </p>
        <RefreshButton
          className="patient-refresh-button patient-desktop-refresh"
          loading={loading}
          aria-label={text("Refresh dashboard")}
          title={text("Refresh dashboard")}
          onClick={refreshDashboard}
        />
      </div>
      {loading ? (
        <InlineState type="loading" title={text("Loading your dashboard…")} />
      ) : error ? (
        <div role="alert">
          <InlineState
            type="error"
            title={text("Could not load your dashboard")}
            message={patientMessage(error)}
            action={{ label: text("Try again"), onClick: refreshDashboard }}
          />
        </div>
      ) : (
        <>
          <DashboardDocuments
            results={documents.results}
            loading={documents.loading}
            failedCount={documents.failed.length}
            onRetry={documents.refresh}
          />
          {nextVisit ? (
            <DashboardVisit
              booking={nextVisit}
              resource={resources[nextVisit.resourceId]}
              documents={nextVisitDocuments}
              documentsLoading={documents.loading}
            />
          ) : (
            <EmptyState
              title={text("No upcoming appointments")}
              icon={<CalendarDays />}
              message={drafts.length
                ? text("Continue a saved draft below, or start a new booking.")
                : text("Choose a doctor or medical machine to get started.")}
              action={drafts.length
                ? { label: text("View all requests"), to: "/appointments" }
                : { label: text("Find Care"), to: "/search" }}
            />
          )}
          <DashboardBookingList
            title={text("Other appointments")}
            bookings={otherVisits}
            resources={resources}
            emptyMessage="No other upcoming appointments."
          />
          <DashboardBookingList
            title={text("Saved drafts")}
            bookings={drafts}
            resources={resources}
            emptyMessage="No saved drafts."
          />
          <DashboardBookingList
            title={text("Past visits")}
            bookings={completed}
            resources={resources}
            emptyMessage="No completed visits yet."
          />
        </>
      )}
      <CircleDashboardPreview />
    </section>
  );
}

