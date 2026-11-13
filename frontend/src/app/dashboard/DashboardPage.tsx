import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../auth/AuthContext";
import { InlineState } from "../../components/ui/InlineState";
import { SButton } from "../../components/ui/SButton";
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
import "../appointments/appointments.css";
import "./dashboard.css";

export default function DashboardPage() {
  const { user } = useAuth();
  const { i18n } = useTranslation();
  const { bookings, resourceNames, loading, error, refresh } =
    usePatientBookings();
  const [now, setNow] = useState(Date.now);
  const { nextVisit, otherVisits, drafts, completed } = selectDashboardBookings(
    bookings,
    now,
  );

  // Check all in-review bookings for corrections, plus the displayed visit's files.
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

  return (
    <section
      className="patient-appointments patient-home"
      aria-labelledby="patient-home-heading"
      dir={i18n.dir()}
    >
      <header className="patient-home-heading">
        <div>
          <h1 id="patient-home-heading">
            {getPatientGreeting(now)}
            {user?.full_name ? `, ${user.full_name.split(" ")[0]}` : ""}.
          </h1>
          <p className="patient-secondary">
            Your care, with a clearer next step.
          </p>
        </div>
        <Link className="patient-home-search" to="/search">
          <img src={searchIcon} width="15.5" height="15.5" alt="" />
          Search for care, a doctor or a service
        </Link>
      </header>
      <div className="patient-home-toolbar">
        <p className="patient-secondary">
          Times shown in {Intl.DateTimeFormat().resolvedOptions().timeZone}.
        </p>
        <SButton
          variant="secondary"
          disabled={loading}
          onClick={refreshDashboard}
        >
          Refresh dashboard
        </SButton>
      </div>
      {loading ? (
        <InlineState type="loading" title="Loading your dashboard…" />
      ) : error ? (
        <div role="alert">
          <InlineState
            type="error"
            title="Could not load your dashboard"
            message={error}
            action={{ label: "Try again", onClick: refreshDashboard }}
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
              resourceName={resourceNames[nextVisit.resourceId]}
              documents={nextVisitDocuments}
              documentsLoading={documents.loading}
            />
          ) : (
            <div className="patient-home-empty">
              <h2>No upcoming appointments</h2>
              <p className="patient-secondary">
                {drafts.length
                  ? "Continue a saved draft below, or start a new booking."
                  : "Choose a doctor or medical machine to get started."}
              </p>
              <Link className="patient-home-primary" to="/book">
                Book appointment
              </Link>
              <Link to="/appointments">View all requests</Link>
            </div>
          )}
          <DashboardBookingList
            title="Other appointments"
            bookings={otherVisits}
            resourceNames={resourceNames}
            emptyMessage="No other upcoming appointments."
          />
          <DashboardBookingList
            title="Saved drafts"
            bookings={drafts}
            resourceNames={resourceNames}
            emptyMessage="No saved drafts."
          />
          <DashboardBookingList
            title="Past visits"
            bookings={completed}
            resourceNames={resourceNames}
            emptyMessage="No completed visits yet."
          />
        </>
      )}
    </section>
  );
}
