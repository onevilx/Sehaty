import { usePatientTranslation } from "../../i18n/patient";
import { Link } from "react-router";
import { SButton, SButtonLink } from "../../components/ui/SButton";
import { getDocumentLabel } from "./booking-labels";
import type { BookingWorkspaceState } from "./useBookingWorkspace";

interface BookingActionsProps {
  workspace: BookingWorkspaceState;
  narrow: boolean;
  onChooseAnotherTime: () => void;
}

export default function BookingActions({
  workspace,
  narrow,
  onChooseAnotherTime,
}: BookingActionsProps) {
  const { text } = usePatientTranslation();

  const submitted = workspace.booking && workspace.booking.status !== "DRAFT";
  const ownHold = workspace.active && Boolean(workspace.token);
  const pendingAssociation = Boolean(
    workspace.token && !workspace.hold && !submitted,
  );
  if (!workspace.resource) return null;
  return (
    <footer className="booking-action-dock">
      {submitted ? (
        <>
          <SButtonLink
            to={`/appointments?bookingId=${encodeURIComponent(workspace.booking!.id)}`}
            className="booking-primary"
            block
          >
            {text("View Appointment")}
          </SButtonLink>
          <Link to="/dashboard">{text("Back to Home")}</Link>
        </>
      ) : ownHold ? (
        <>
          <SButton
            className="booking-primary"
            block
            disabled={
              !workspace.canEdit ||
              Boolean(workspace.busy) ||
              workspace.required === null ||
              workspace.missing.length > 0
            }
            onClick={() =>
              void (workspace.reviewing
                ? workspace.submit()
                : workspace.review())
            }
          >
            {workspace.reviewing
              ? text("Submit Booking Request")
              : text("Review Request")}
          </SButton>
          {workspace.missing.length > 0 && (
            <p className="booking-small">
              {text("Still needed:")}{" "}
              {workspace.missing.map(getDocumentLabel).join(", ")}
            </p>
          )}
        </>
      ) : !workspace.active && !pendingAssociation ? (
        <SButton
          className="booking-primary"
          block
          disabled={
            !workspace.canReserve ||
            Boolean(workspace.busy) ||
            !workspace.selected ||
            workspace.resource.status !== "ONLINE"
          }
          onClick={() => void workspace.acquire()}
        >
          {text("Reserve selected time")}
        </SButton>
      ) : null}
      {narrow &&
        !submitted &&
        !workspace.active &&
        !pendingAssociation &&
        !workspace.selected && (
          <SButton
            className="patient-button"
            variant="secondary"
            onClick={() => onChooseAnotherTime()}
          >
            {text("Choose another time")}
          </SButton>
        )}
      {!submitted && workspace.token && (
        <SButton
          className="patient-button"
          variant="ghost"
          disabled={Boolean(workspace.busy) || !workspace.canRelease}
          onClick={() => {
            if (
              window.confirm(
                text(
                  "Release this time? Your saved draft and documents will be kept.",
                ),
              )
            )
              void workspace.release();
          }}
        >
          {text("Release hold to change time")}
        </SButton>
      )}
    </footer>
  );
}

