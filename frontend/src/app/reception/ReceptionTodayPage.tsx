import {
  IdentityAvatar,
  IdentityLabel,
} from "../../components/ui/IdentityAvatar";
import { AdminSelect } from "../admin/shared/AdminControls";
import { SButton } from "../../components/ui/SButton";
import { RefreshButton } from "../../components/ui/RefreshButton";
import {
  receptionText,
  receptionLocale,
  receptionStatus,
  receptionError,
  useReceptionTranslation,
} from "./reception-i18n";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router";

import calendarKpiIcon from "../../assets/reception/figma-icons/kpi-calendar.svg";
import messageKpiIcon from "../../assets/reception/figma-icons/kpi-message.svg";
import queueKpiIcon from "../../assets/reception/figma-icons/kpi-queue.svg";
import reviewKpiIcon from "../../assets/reception/figma-icons/kpi-review.svg";
import messagePanelIcon from "../../assets/reception/figma-icons/panel-message.svg";
import queuePanelIcon from "../../assets/reception/figma-icons/panel-queue.svg";
import connectedIcon from "../../assets/reception/figma-icons/status-connected.svg";
import { TodayCheckInDialog } from "./TodayCheckInDialog";
import { TodayQuickReview } from "./TodayQuickReview";
import type { StaffReviewBooking } from "./useReceptionReviews";
import { useReceptionQueue } from "./useReceptionQueue";
import { useReceptionReviews } from "./useReceptionReviews";

type FollowUpCategory = "needs-response" | "waiting";
type ReviewSort = "priority" | "oldest" | "newest";

const REVIEW_SORTS: Array<{ value: ReviewSort; label: string }> = [
  { value: "priority", label: "Priority first" },
  { value: "oldest", label: "Oldest pending" },
  { value: "newest", label: "Newest submitted" },
];

function formatTime(value: string | null, timeZone: string) {
  if (!value) return receptionText("Time pending");

  return new Intl.DateTimeFormat(receptionLocale(), {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone,
  }).format(new Date(value));
}

function getDocumentNote(booking: StaffReviewBooking) {
  const correction = booking.documents.find((document) =>
    ["CORRECTION_REQUIRED", "NEEDS_CORRECTION"].includes(document.status),
  );
  if (correction)
    return (
      correction.correctionReason ?? receptionText("Document needs correction")
    );

  if (booking.documents.length === 0)
    return receptionText("Required documents need review");

  const accepted = booking.documents.filter((document) =>
    ["APPROVED", "ACCEPTED"].includes(document.status),
  ).length;
  return receptionText("{{checked}} of {{total}} files checked", {
    checked: accepted,
    total: booking.documents.length,
  });
}

function formatCreatedAge(value: string) {
  const minutes = Math.max(
    0,
    Math.floor((Date.now() - new Date(value).getTime()) / 60_000),
  );
  const formatter = new Intl.RelativeTimeFormat(receptionLocale(), {
    numeric: "auto",
    style: "short",
  });
  return minutes < 60
    ? formatter.format(-minutes, "minute")
    : minutes < 1440
      ? formatter.format(-Math.floor(minutes / 60), "hour")
      : formatter.format(-Math.floor(minutes / 1440), "day");
}

function getReviewPriority(booking: StaffReviewBooking) {
  if (
    booking.documents.some((document) =>
      ["CORRECTION_REQUIRED", "NEEDS_CORRECTION"].includes(document.status),
    )
  ) {
    return 3;
  }

  if (booking.documents.length === 0) return 2;
  if (booking.status === "IN_REVIEW") return 1;
  return 0;
}

export default function ReceptionTodayPage() {
  const { timeZone } = useReceptionTranslation();
  const navigate = useNavigate();
  const [isCheckInOpen, setIsCheckInOpen] = useState(false);
  const [selectedArrivalId, setSelectedArrivalId] = useState<string | null>(
    null,
  );
  const [followUpCategory, setFollowUpCategory] =
    useState<FollowUpCategory>("needs-response");
  const [reviewSort, setReviewSort] = useState<ReviewSort>("priority");
  const [selectedReviewId, setSelectedReviewId] = useState<string | null>(null);
  const {
    bookings,
    isLoading: reviewsLoading,
    errorMessage: reviewsError,
    refresh: refreshReviews,
  } = useReceptionReviews();
  const {
    resources,
    approvedArrivals,
    isLoading: queueLoading,
    errorMessage: queueError,
    actionError,
    checkingInId,
    connectionState,
    canCheckIn,
    refresh,
    checkIn,
  } = useReceptionQueue();

  const pendingReviews = useMemo(
    () =>
      bookings.filter(
        (booking) =>
          booking.status === "SUBMITTED" || booking.status === "IN_REVIEW",
      ),
    [bookings],
  );
  const sortedReviews = useMemo(() => {
    const nextReviews = [...pendingReviews];

    if (reviewSort === "oldest") {
      return nextReviews.sort((left, right) =>
        left.createdAt.localeCompare(right.createdAt),
      );
    }

    if (reviewSort === "newest") {
      return nextReviews.sort((left, right) =>
        right.createdAt.localeCompare(left.createdAt),
      );
    }

    return nextReviews.sort(
      (left, right) =>
        getReviewPriority(right) - getReviewPriority(left) ||
        left.createdAt.localeCompare(right.createdAt),
    );
  }, [pendingReviews, reviewSort]);
  const activeQueueEntries = resources.flatMap((resource) => resource.entries);
  const waitingFollowUps = pendingReviews.filter((booking) =>
    booking.documents.some((document) =>
      ["CORRECTION_REQUIRED", "NEEDS_CORRECTION"].includes(document.status),
    ),
  );
  const responseFollowUps = pendingReviews.filter(
    (booking) => !waitingFollowUps.includes(booking),
  );
  const followUps =
    followUpCategory === "waiting" ? waitingFollowUps : responseFollowUps;
  const now = new Date();
  const clinicDate = new Intl.DateTimeFormat(receptionLocale(), {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone,
  }).format(now);

  const openCheckIn = (bookingId?: string) => {
    if (!canCheckIn) return;
    setSelectedArrivalId(bookingId ?? null);
    setIsCheckInOpen(true);
  };

  return (
    <section className="today-page">
      <header className="today-heading">
        <div>
          <h1>{receptionText("Today")}</h1>
          <p>
            {receptionText(
              "Your clinic’s daily activity, with a clear next step.",
            )}
          </p>
        </div>

        <SButton
          variant="primary"
          type="button"
          className="today-primary-button today-heading-checkin"
          disabled={!canCheckIn || queueLoading || Boolean(queueError)}
          onClick={() => openCheckIn()}
        >
          {receptionText("Check in patient")}
        </SButton>

        <RefreshButton
          loading={reviewsLoading || queueLoading}
          onClick={() => {
            void refresh();
            refreshReviews();
          }}
        />
        <div className="today-clinic-time">
          <time dateTime={now.toISOString()}>{clinicDate}</time>
          <div className="today-connection-state" role="status">
            <img src={connectedIcon} alt="" aria-hidden="true" />
            {connectionState === "connected"
              ? receptionText("Connected")
              : receptionText("Reconnecting")}
            <small>{receptionText("Clinic time")}</small>
          </div>
        </div>
      </header>

      {reviewsError && <p role="alert">{receptionError(reviewsError)}</p>}
      <div
        className="today-kpis"
        aria-label={receptionText("Today operational summary")}
      >
        <button
          type="button"
          className="today-kpi primary"
          onClick={() => navigate("/reception/reviews")}
        >
          <span>{receptionText("Needs Review")}</span>
          <img src={reviewKpiIcon} alt="" aria-hidden="true" />
          <strong>{pendingReviews.length}</strong>
          <small>{receptionText("Requests awaiting action")}</small>
        </button>
        <button
          type="button"
          className="today-kpi"
          onClick={() => navigate("/reception/queue")}
        >
          <span>{receptionText("In Queue Now")}</span>
          <img src={queueKpiIcon} alt="" aria-hidden="true" />
          <strong>{activeQueueEntries.length}</strong>
          <small>{receptionText("Waiting, called or in session")}</small>
        </button>
        <button
          type="button"
          className="today-kpi"
          onClick={() => openCheckIn()}
        >
          <span>{receptionText("Expected Arrivals")}</span>
          <img src={calendarKpiIcon} alt="" aria-hidden="true" />
          <strong>{approvedArrivals.length}</strong>
          <small>{receptionText("Approved, not checked in")}</small>
        </button>
        <div className="today-kpi">
          <span>{receptionText("Document follow-ups")}</span>
          <img src={messageKpiIcon} alt="" aria-hidden="true" />
          <strong>{waitingFollowUps.length}</strong>
          <small>
            {receptionText("Bookings awaiting corrected documents")}
          </small>
        </div>
      </div>

      <div className="today-primary-workspace">
        <section className="today-panel today-review-panel">
          <header>
            <h2>{receptionText("Review Inbox")}</h2>
            <SButton
              variant="ghost"
              type="button"
              onClick={() => navigate("/reception/reviews")}
            >
              {receptionText("View all requests")}
            </SButton>
          </header>
          <div className="today-panel-subheading">
            <span>{receptionText("Priority requests · Requested times")}</span>
            <div className="today-review-sort">
              <AdminSelect
                label={receptionText("Request order")}
                value={reviewSort}
                onChange={(value) => setReviewSort(value as ReviewSort)}
                sorted
                options={REVIEW_SORTS.map((option) => ({
                  ...option,
                  label: receptionText(option.label),
                }))}
                className="reception-select"
              />
            </div>
          </div>

          <div className="today-review-list">
            {reviewsLoading ? (
              <p className="today-panel-state">
                {receptionText("Loading review requests…")}
              </p>
            ) : pendingReviews.length === 0 ? (
              <p className="today-panel-state">
                {receptionText("No requests need review.")}
              </p>
            ) : (
              sortedReviews.slice(0, 5).map((booking, index) => (
                <button
                  key={booking.id}
                  type="button"
                  className={
                    index === 0
                      ? "today-review-row priority"
                      : "today-review-row"
                  }
                  aria-label={receptionText("Quick review {{name}}", {
                    name: booking.patientName ?? receptionText("Patient"),
                  })}
                  onClick={() => setSelectedReviewId(booking.id)}
                >
                  <IdentityAvatar
                    name={booking.patientName}
                    src={booking.patientAvatarUrl}
                    size={40}
                  />
                  <span className="today-review-person">
                    <strong>
                      {booking.patientName ?? receptionText("Patient")}
                    </strong>
                    <small>
                      <IdentityLabel
                        name={booking.resourceName}
                        src={booking.resourceAvatarUrl}
                        type={booking.resourceType}
                        size={24}
                      >
                        {booking.resourceName ??
                          receptionText("Resource pending")}
                      </IdentityLabel>
                    </small>
                  </span>
                  <span className="today-review-kind">
                    {booking.type === "consultation"
                      ? receptionText("Consultation")
                      : receptionText("Machine")}
                  </span>
                  <strong className="today-review-action">
                    {receptionText("Review")}
                  </strong>
                  <span className="today-review-details">
                    <span
                      className={`today-status ${booking.status.toLowerCase().replace("_", "-")}`}
                    >
                      {booking.status === "IN_REVIEW"
                        ? receptionText("In review")
                        : receptionText("Submitted")}
                    </span>
                    <strong className="today-review-time">
                      {formatTime(booking.slotStartAt, timeZone)}
                    </strong>
                    <span className="today-review-note">
                      {getDocumentNote(booking)}
                    </span>
                    <time
                      className="today-review-age"
                      dateTime={booking.createdAt}
                    >
                      {formatCreatedAge(booking.createdAt)}
                    </time>
                  </span>
                </button>
              ))
            )}
          </div>
        </section>

        <section className="today-panel today-queue-panel">
          <header>
            <div>
              <h2>{receptionText("Queue Now")}</h2>
              <p>{receptionText("A clear view of doctors and machines")}</p>
            </div>
            <img src={queuePanelIcon} alt="" aria-hidden="true" />
          </header>

          <div className="today-resource-list">
            {queueLoading ? (
              <p className="today-panel-state">
                {receptionText("Loading queue resources…")}
              </p>
            ) : queueError ? (
              <p className="today-panel-state" role="alert">
                {receptionError(queueError)}
              </p>
            ) : resources.length === 0 ? (
              <p className="today-panel-state">
                {receptionText("No queue resources available.")}
              </p>
            ) : (
              resources.slice(0, 5).map((resource) => {
                const waiting = resource.entries.filter(
                  (entry) => entry.status === "WAITING",
                ).length;
                const called = resource.entries.filter(
                  (entry) => entry.status === "CALLED",
                ).length;
                const inProgress = resource.entries.filter(
                  (entry) => entry.status === "IN_PROGRESS",
                ).length;

                return (
                  <button
                    key={resource.id}
                    type="button"
                    className="today-resource-card"
                    onClick={() => navigate("/reception/queue")}
                  >
                    <span className="today-resource-heading">
                      <strong>
                        <IdentityLabel
                          name={resource.name}
                          src={resource.avatarUrl}
                          type={resource.type}
                          size={24}
                        />
                      </strong>
                      <em className={resource.status.toLowerCase()}>
                        {receptionStatus(resource.status)}
                      </em>
                    </span>
                    <span className="today-resource-count">
                      <small>
                        {resource.type === "DOCTOR"
                          ? receptionText("Doctor")
                          : receptionText("Machine")}
                      </small>
                      <strong>{waiting}</strong> {receptionText("waiting")}
                    </span>
                    {resource.entries.length === 0 ? (
                      <small>{receptionText("No active queue")}</small>
                    ) : (
                      <span className="today-resource-context">
                        <small>
                          {receptionText("Called")} {called}
                        </small>
                        <small>
                          {receptionText("In progress")} {inProgress}
                        </small>
                      </span>
                    )}
                    {resource.status === "PAUSED" && waiting > 0 && (
                      <small className="today-resource-warning">
                        {receptionText("Paused with patients waiting")}
                      </small>
                    )}
                  </button>
                );
              })
            )}
          </div>

          <SButton
            variant="ghost"
            type="button"
            className="today-panel-link"
            onClick={() => navigate("/reception/queue")}
          >
            {receptionText("Open Live Queue")}
          </SButton>
        </section>
      </div>

      <div className="today-secondary-workspace">
        <section className="today-panel today-arrivals-panel">
          <header>
            <h2>{receptionText("Expected Arrivals")}</h2>
            <SButton
              variant="ghost"
              type="button"
              onClick={() => openCheckIn()}
            >
              {receptionText("View all")}
            </SButton>
          </header>
          <p>
            {receptionText(
              "Approved visits not yet checked in. Confirm physical presence when the patient arrives.",
            )}
          </p>

          <div className="today-arrival-list">
            {approvedArrivals.length === 0 ? (
              <p className="today-panel-state">
                {receptionText("No approved arrivals waiting.")}
              </p>
            ) : (
              approvedArrivals.slice(0, 3).map((arrival) => (
                <div key={arrival.id} className="today-arrival-row">
                  <time>{formatTime(arrival.slotStartAt, timeZone)}</time>
                  <span>
                    <strong>
                      <IdentityLabel
                        name={arrival.patientName}
                        src={arrival.patientAvatarUrl}
                        size={28}
                      />
                    </strong>
                    <small>
                      <IdentityLabel
                        name={arrival.resourceName}
                        src={arrival.resourceAvatarUrl}
                        type={arrival.resourceType}
                        size={24}
                      />
                    </small>
                  </span>
                  <SButton
                    variant="secondary"

                    type="button"
                    onClick={() => openCheckIn(arrival.id)}
                  >
                    {receptionText("Check in")}
                  </SButton>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="today-panel today-followups-panel">
          <header>
            <h2>{receptionText("Follow-ups")}</h2>
            <img src={messagePanelIcon} alt="" aria-hidden="true" />
          </header>

          <div
            className="today-followup-tabs"
            role="tablist"
            aria-label={receptionText("Follow-up categories")}
          >
            <button
              type="button"
              role="tab"
              aria-selected={followUpCategory === "needs-response"}
              className={followUpCategory === "needs-response" ? "active" : ""}
              onClick={() => setFollowUpCategory("needs-response")}
            >
              {receptionText("Needs review")}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={followUpCategory === "waiting"}
              className={followUpCategory === "waiting" ? "active" : ""}
              onClick={() => setFollowUpCategory("waiting")}
            >
              {receptionText("Waiting on patient")}
            </button>
          </div>

          <div className="today-followup-list">
            {followUps.length === 0 && (
              <p className="today-panel-state">
                {receptionText("No follow-ups in this category.")}
              </p>
            )}
            {followUps.map((followUp) => (
              <article key={followUp.id}>
                <header>
                  <strong>
                    <IdentityLabel
                      name={followUp.patientName}
                      src={followUp.patientAvatarUrl}
                      size={28}
                    />
                  </strong>
                </header>
                <small>
                  <IdentityLabel
                    name={followUp.resourceName}
                    src={followUp.resourceAvatarUrl}
                    type={followUp.resourceType}
                    size={24}
                  />
                </small>
                <p>{getDocumentNote(followUp)}</p>
                <SButton
                  variant="ghost"
                  type="button"
                  onClick={() =>
                    navigate(
                      `/reception/messages?bookingId=${encodeURIComponent(followUp.id)}`,
                    )
                  }
                >
                  {receptionText("Open conversation")}
                </SButton>
              </article>
            ))}
          </div>
        </section>
      </div>

      <p className="today-quiet-footer">
        {receptionText("The right next step, at the right moment.")}
      </p>

      {canCheckIn ? (
        <TodayCheckInDialog
          arrivals={approvedArrivals}
          initialBookingId={selectedArrivalId}
          checkingInId={checkingInId}
          errorMessage={receptionError(actionError)}
          isOpen={isCheckInOpen}
          onCheckIn={checkIn}
          onClose={() => setIsCheckInOpen(false)}
        />
      ) : null}

      {selectedReviewId && (
        <TodayQuickReview
          bookingId={selectedReviewId}
          onClose={() => setSelectedReviewId(null)}
        />
      )}
    </section>
  );
}

