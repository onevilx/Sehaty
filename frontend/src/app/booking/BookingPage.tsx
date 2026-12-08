import { IdentityLabel } from "../../components/ui/IdentityAvatar";
import { usePatientTranslation, patientMessage } from "../../i18n/patient";
import { useEffect, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../auth/AuthContext";
import { InlineState } from "../../components/ui/InlineState";
import { SButton } from "../../components/ui/SButton";
import { usePatientMobileRefresh } from "../../components/layout/patient-mobile-refresh";
import { useBookingWorkspace } from "./useBookingWorkspace";
import BookingCalendar from "./BookingCalendar";
import BookingInspector from "./BookingInspector";
import BookingPanelSurface from "./BookingPanelSurface";
import "../appointments/appointments.css";
import "./booking.css";

export default function BookingPage() {
  const { user, hasPermission } = useAuth();
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const entry = params.get("resourceId") || params.get("bookingId");
  if (!hasPermission("read", "booking"))
    return <InlineState type="error" title={t("interface.forbiddenTitle")} />;
  if (!entry) return <Navigate to="/search" replace />;
  return <BookingWorkspace key={`${user?.id}:${entry}`} />;
}

function BookingWorkspace() {
  const { text } = usePatientTranslation();
  const [params, setParams] = useSearchParams();
  const { i18n } = useTranslation();
  const workspace = useBookingWorkspace(
    params.get("resourceId"),
    params.get("bookingId"),
    (booking) => {
      setParams(
        { resourceId: booking.resourceId, bookingId: booking.id },
        { replace: true },
      );
    },
  );
  const [narrow, setNarrow] = useState(
    () => window.matchMedia("(max-width: 1100px)").matches,
  );
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const availabilityLoading = Object.values(workspace.days).some(
    (day) => day.loading,
  );
  usePatientMobileRefresh(
    workspace.resource ? workspace.refreshCalendar : workspace.retry,
    workspace.loading || availabilityLoading,
  );
  useEffect(() => {
    const media = window.matchMedia("(max-width: 1100px)");
    const change = () => setNarrow(media.matches);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  return (
    <section
      className="patient-appointments booking-workspace"
      dir={i18n.dir()}
      aria-labelledby="booking-title"
    >
      <Link className="booking-back" to="/search">
        {text("← Back to Find Care")}
      </Link>
      <header className="booking-page-heading">
        <div>
          <h1 id="booking-title">
            {narrow
              ? text("Choose your time.")
              : text("A time for you. A clearer next step.")}
          </h1>
          <p>
            {narrow
              ? text("Once held, prepare and send your request.")
              : text(
                  "Choose a time, then add documents and send your request during the hold.",
                )}
          </p>
        </div>
        {workspace.resource && (
          <div className="booking-resource">
            <strong>
              <IdentityLabel
                name={workspace.resource.name}
                src={workspace.resource.avatarUrl}
                type={workspace.resource.type}
                size={28}
              >
                <bdi>{workspace.resource.name}</bdi>
              </IdentityLabel>
            </strong>
            <span>
              {workspace.resource.type === "DOCTOR"
                ? text("Doctor")
                : text("Medical machine")}
            </span>
          </div>
        )}
      </header>
      {workspace.error && (
        <div role="alert" className="booking-message booking-error">
          <p>{patientMessage(workspace.error)}</p>
          {!workspace.resource && (
            <SButton
              className="patient-button"
              variant="secondary"
              onClick={workspace.retry}
            >
              {text("Try again")}
            </SButton>
          )}
        </div>
      )}
      {workspace.notice && (
        <p role="status" className="booking-message">
          {patientMessage(workspace.notice)}
        </p>
      )}
      {workspace.busy && (
        <p role="status" className="booking-message">
          {patientMessage(workspace.busy)}
        </p>
      )}
      {workspace.loading ? (
        <InlineState
          type="loading"
          title={text("Loading your booking workspace…")}
        />
      ) : workspace.resource ? (
        <>
          {workspace.resource.status !== "ONLINE" && (
            <p className="booking-message" role="status">
              {text(
                "This resource is not accepting booking requests right now.",
              )}
            </p>
          )}
          <div className="booking-columns">
            <BookingCalendar
              workspace={workspace}
              locale={i18n.language}
              narrow={narrow}
              onSelectSlot={(slot) => {
                workspace.choose(slot);
                if (narrow) setInspectorOpen(true);
              }}
            />
            <BookingPanelSurface
              narrow={narrow}
              open={inspectorOpen}
              onOpenChange={setInspectorOpen}
              direction={i18n.dir()}
            >
              <BookingInspector
                workspace={workspace}
                locale={i18n.language}
                narrow={narrow}
                onChooseAnotherTime={() => setInspectorOpen(false)}
              />
            </BookingPanelSurface>
          </div>
        </>
      ) : null}
    </section>
  );
}

