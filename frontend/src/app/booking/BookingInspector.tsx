import { IdentityLabel } from "../../components/ui/IdentityAvatar";
import {
  usePatientTranslation,
  patientStatus,
  patientMessage,
} from "../../i18n/patient";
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
  const { text } = usePatientTranslation();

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
    <aside className="booking-inspector" aria-label={text("Your booking")}>
      <h2 className="booking-inspector-heading">{text("Your booking")}</h2>
      {                                                                           }
      {narrow && workspace.error && (
        <p role="alert" className="booking-message booking-error">
          {patientMessage(workspace.error)}
        </p>
      )}
      {narrow && workspace.notice && (
        <p role="status" className="booking-message">
          {patientMessage(workspace.notice)}
        </p>
      )}
      {narrow && workspace.busy && (
        <p role="status" className="booking-message">
          {patientMessage(workspace.busy)}
        </p>
      )}
      {workspace.hold?.status === "ACTIVE" && (
        <div className="booking-hold-summary">
          <div>
            <span>{text("Temporarily held for you")}</span>
            <strong role="timer" aria-label={text("Hold time remaining")}>
              {String(Math.floor(workspace.remaining / 60)).padStart(2, "0")}:
              {String(workspace.remaining % 60).padStart(2, "0")}
            </strong>
          </div>
          <h3>
            <IdentityLabel
              name={workspace.resource.name}
              src={workspace.resource.avatarUrl}
              type={workspace.resource.type}
              size={28}
            >
              <bdi>{workspace.resource.name}</bdi>
            </IdentityLabel>
          </h3>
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
                ? text("Your request is submitted.")
                : text("Booking status: {{status}}", {
                    status: patientStatus(workspace.booking?.status || ""),
                  })}
            </h2>
            <p>
              {text(
                "Your saved request and documents are available in My Appointments. Reception approval is a separate step.",
              )}
            </p>
            <div className="patient-info-box">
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
              {workspace.booking?.slot && (
                <p>{dateTime(workspace.booking.slot.startAt)}</p>
              )}
              <p>
                {text("Reference:")} <bdi>{workspace.booking?.id}</bdi>
              </p>
            </div>
          </>
        ) : pendingAssociation ? (
          <>
            <h2>{text("Finish securing your draft.")}</h2>
            <p>
              {text(
                "The Slot hold was acquired, but its association with your draft could not be confirmed. Retry using the same hold, or release it.",
              )}
            </p>
            <SButton
              className="patient-button"
              variant="secondary"
              disabled={Boolean(workspace.busy) || !workspace.canAssociate}
              onClick={() => void workspace.retryAttach()}
            >
              {text("Retry draft association")}
            </SButton>
          </>
        ) : workspace.reviewing && ownHold ? (
          <>
            <h2>{text("Review your request")}</h2>
            <div className="patient-info-box">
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
              {workspace.selected && (
                <p>{dateTime(workspace.selected.startAt)}</p>
              )}
              <p>
                <bdi>{workspace.clinic?.name}</bdi>
              </p>
              <p>
                {workspace.reason.trim() || text("No booking reason provided.")}
              </p>
            </div>
            {workspace.documents.map((doc) => (
              <div className="booking-file-summary" key={doc.id}>
                <strong>
                  {getDocumentLabel(doc.docType)} · {patientStatus(doc.status)}
                </strong>
                <p>
                  <bdi>{doc.fileName}</bdi>
                </p>
              </div>
            ))}
            <SButton
              className="patient-button"
              variant="ghost"
              disabled={Boolean(workspace.busy)}
              onClick={() => workspace.setReviewing(false)}
            >
              {text("Adjust information and documents")}
            </SButton>
            <p className="booking-small patient-secondary">
              {text(
                "Submitting sends a request for Reception review. Approval comes later.",
              )}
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
                    ? text("Choose another time.")
                    : text("Your visit starts here.")}
                </h2>
                <p>
                  {workspace.booking
                    ? text(
                        "Your draft and uploaded documents are safe. Select an available time to get a new hold.",
                      )
                    : text(
                        "Choose an available time. Once held, you’ll have five minutes to add documents and send your request.",
                      )}
                </p>
                {!workspace.booking && (
                  <ul className="booking-guidance">
                    <li>
                      <img src={clockIcon} alt="" />
                      {text("Choose a time and secure a five-minute hold.")}
                    </li>
                    <li>
                      <img src={documentIcon} alt="" />
                      {text("Add the required documents.")}
                    </li>
                    <li>
                      <img src={checkIcon} alt="" />
                      {text("Review and submit for Reception.")}
                    </li>
                  </ul>
                )}
                {workspace.selected && (
                  <div className="patient-info-box">
                    <strong>{text("Selected time")}</strong>
                    <p>{dateTime(workspace.selected.startAt)}</p>
                    <p className="booking-small">
                      {text("This selection is not a hold yet.")}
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

