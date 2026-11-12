import { useEffect, useRef } from "react";
import { SButton } from "../../components/ui/SButton";
import BookingDraftForm from "./BookingDraftForm";
import BookingActions from "./BookingActions";
import { getDocumentLabel } from "./booking-labels";
import calendarIcon from "../../assets/booking/calendar.svg";
import clockIcon from "../../assets/booking/clock.svg";
import documentIcon from "../../assets/booking/document.svg";
import checkIcon from "../../assets/booking/check.svg";
import submittedIcon from "../../assets/booking/submitted.svg";
import type { BookingWorkspaceState } from "./useBookingWorkspace";

interface BookingInspectorProps {
  workspace: BookingWorkspaceState;
  locale: string;
  narrow: boolean;
  onChooseAnotherTime: () => void;
}

export default function BookingInspector({
  workspace,
  locale,
  narrow,
  onChooseAnotherTime,
}: BookingInspectorProps) {
  const submitted = workspace.booking && workspace.booking.status !== "DRAFT";
  const ownHold = workspace.active && Boolean(workspace.token);
  const pendingAssociation = Boolean(
    workspace.token && !workspace.hold && !submitted,
  );
  const inspectorBody = useRef<HTMLDivElement>(null);
  const dateTime = (value: string) =>
    new Intl.DateTimeFormat(locale, {
      timeZone: workspace.clinic?.timezone,
      dateStyle: "medium",
      timeStyle: "short",
      hourCycle: "h23",
    }).format(new Date(value));
  useEffect(() => {
    if (inspectorBody.current) inspectorBody.current.scrollTop = 0;
  }, [workspace.reviewing, submitted, ownHold]);
  if (!workspace.resource) return null;
  return (
    <aside className="booking-inspector" aria-label="Your booking">
      <h2 className="booking-inspector-heading">Your booking</h2>
      {workspace.hold?.status === "ACTIVE" && (
        <div className="booking-hold-summary">
          <div>
            <span>Temporarily held for you</span>
            <strong role="timer" aria-label="Hold time remaining">
              {String(Math.floor(workspace.remaining / 60)).padStart(2, "0")}:
              {String(workspace.remaining % 60).padStart(2, "0")}
            </strong>
          </div>
          <h3>{workspace.resource.name}</h3>
          {workspace.selected && <p>{dateTime(workspace.selected.startAt)}</p>}
        </div>
      )}
      <div className="booking-inspector-body" ref={inspectorBody}>
        {submitted ? (
          <>
            <div className="booking-guidance-icon">
              <img src={submittedIcon} alt="" />
            </div>
            <h2>
              {workspace.booking?.status === "SUBMITTED"
                ? "Your request is submitted."
                : `Booking status: ${workspace.booking?.status.replace(/_/g, " ").toLowerCase()}`}
            </h2>
            <p>
              Your saved request and documents are available in My Appointments.
              Reception approval is a separate step.
            </p>
            <div className="patient-info-box">
              <strong>{workspace.resource.name}</strong>
              {workspace.booking?.slot && (
                <p>{dateTime(workspace.booking.slot.startAt)}</p>
              )}
              <p>Reference: {workspace.booking?.id}</p>
            </div>
          </>
        ) : pendingAssociation ? (
          <>
            <h2>Finish securing your draft.</h2>
            <p>
              The Slot hold was acquired, but its association with your draft
              could not be confirmed. Retry using the same hold, or release it.
            </p>
            <SButton
              className="patient-button"
              variant="secondary"
              disabled={Boolean(workspace.busy)}
              onClick={() => void workspace.retryAttach()}
            >
              Retry draft association
            </SButton>
          </>
        ) : workspace.reviewing && ownHold ? (
          <>
            <h2>Review your request</h2>
            <div className="patient-info-box">
              <strong>{workspace.resource.name}</strong>
              {workspace.selected && (
                <p>{dateTime(workspace.selected.startAt)}</p>
              )}
              <p>{workspace.clinic?.name}</p>
              <p>{workspace.reason.trim() || "No booking reason provided."}</p>
            </div>
            {workspace.documents.map((doc) => (
              <div className="booking-file-summary" key={doc.id}>
                <strong>
                  {getDocumentLabel(doc.docType)} ·{" "}
                  {doc.status.toLowerCase().replace(/_/g, " ")}
                </strong>
                <p>{doc.fileName}</p>
              </div>
            ))}
            <SButton
              className="patient-button"
              variant="ghost"
              disabled={Boolean(workspace.busy)}
              onClick={() => workspace.setReviewing(false)}
            >
              Adjust information and documents
            </SButton>
            <p className="booking-small patient-secondary">
              Submitting sends a request for Reception review. Approval comes
              later.
            </p>
          </>
        ) : (
          <>
            {!ownHold && (
              <>
                <div className="booking-guidance-icon">
                  <img src={calendarIcon} alt="" />
                </div>
                <h2>
                  {workspace.booking
                    ? "Choose another time."
                    : "Your visit starts here."}
                </h2>
                <p>
                  {workspace.booking
                    ? "Your draft and uploaded documents are safe. Select an available time to get a new hold."
                    : "Choose an available time. Once held, you’ll have five minutes to add documents and send your request."}
                </p>
                {!workspace.booking && (
                  <ul className="booking-guidance">
                    <li>
                      <img src={clockIcon} alt="" />
                      Choose a time and secure a five-minute hold.
                    </li>
                    <li>
                      <img src={documentIcon} alt="" />
                      Add the required documents.
                    </li>
                    <li>
                      <img src={checkIcon} alt="" />
                      Review and submit for Reception.
                    </li>
                  </ul>
                )}
                {workspace.selected && (
                  <div className="patient-info-box">
                    <strong>Selected time</strong>
                    <p>{dateTime(workspace.selected.startAt)}</p>
                    <p className="booking-small">
                      This selection is not a hold yet.
                    </p>
                  </div>
                )}
              </>
            )}
            {workspace.booking && <BookingDraftForm workspace={workspace} />}
          </>
        )}
      </div>
      <BookingActions
        workspace={workspace}
        narrow={narrow}
        onChooseAnotherTime={onChooseAnotherTime}
      />
    </aside>
  );
}
