import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import type { TFunction } from "i18next";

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

const REVIEW_SORTS: Array<{ value: ReviewSort; labelKey: string }> = [
  { value: "priority", labelKey: "today.review.sort.priority" },
  { value: "oldest", labelKey: "today.review.sort.oldest" },
  { value: "newest", labelKey: "today.review.sort.newest" },
];

const FOLLOW_UPS = {
  "needs-response": [
    {
      id: "follow-up-omar",
      patientName: "Omar Bennani",
      resourceName: "ECG Machine",
      ageMinutes: 6,
      summaryKey: "today.followUps.samples.location",
    },
    {
      id: "follow-up-nadia",
      patientName: "Nadia El Amrani",
      resourceName: "Abderrahmane Abdoullah",
      ageMinutes: 14,
      summaryKey: "today.followUps.samples.preparation",
    },
  ],
  waiting: [
    {
      id: "follow-up-lina",
      patientName: "Lina Mansouri",
      resourceName: "Youssef Talai",
      ageMinutes: 24,
      summaryKey: "today.followUps.samples.identity",
    },
  ],
} satisfies Record<FollowUpCategory, Array<{
  id: string;
  patientName: string;
  resourceName: string;
  ageMinutes: number;
  summaryKey: string;
}>>;

function getInitials(name: string | null, fallback: string) {
  return (name ?? fallback)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function formatTime(
  value: string | null,
  locale: string,
  t: TFunction<"reception">,
) {
  if (!value) return t("today.fallback.timePending");

  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Africa/Casablanca",
  }).format(new Date(value));
}

function getDocumentNote(
  booking: StaffReviewBooking,
  t: TFunction<"reception">,
) {
  const correction = booking.documents.find(
    (document) => document.status === "NEEDS_CORRECTION",
  );
  if (correction)
    return correction.correctionReason ?? t("today.review.documentCorrection");

  if (booking.documents.length === 0)
    return t("today.review.documentsNeedReview");

  const accepted = booking.documents.filter(
    (document) => document.status === "ACCEPTED",
  ).length;
  return t("today.review.filesChecked", {
    accepted,
    total: booking.documents.length,
  });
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
  const { t, i18n } = useTranslation("reception");
  const navigate = useNavigate();
  const locale = (i18n.language || "en").startsWith("ar")
    ? "ar-MA"
    : "en-GB";
  const [isCheckInOpen, setIsCheckInOpen] = useState(false);
  const [selectedArrivalId, setSelectedArrivalId] = useState<string | null>(null);
  const [followUpCategory, setFollowUpCategory] =
    useState<FollowUpCategory>("needs-response");
  const [reviewSort, setReviewSort] = useState<ReviewSort>("priority");
  const [isSortOpen, setIsSortOpen] = useState(false);
  const [selectedReviewId, setSelectedReviewId] = useState<string | null>(null);
  const { bookings, isLoading: reviewsLoading } = useReceptionReviews();
  const {
    resources,
    approvedArrivals,
    isLoading: queueLoading,
    actionError,
    checkingInId,
    connectionState,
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
  const followUps = FOLLOW_UPS[followUpCategory];
  const now = new Date();
  const clinicDate = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Casablanca",
  }).format(now);

  const openCheckIn = (bookingId?: string) => {
    setSelectedArrivalId(bookingId ?? null);
    setIsCheckInOpen(true);
  };

  return (
    <section className="today-page">
      <header className="today-heading">
        <div>
          <h1>{t("today.title")}</h1>
          <p>{t("today.subtitle")}</p>
        </div>

        <button
          type="button"
          className="today-primary-button today-heading-checkin"
          onClick={() => openCheckIn()}
        >
          {t("today.checkIn.open")}
        </button>

        <div className="today-clinic-time">
          <time dateTime={now.toISOString()}>{clinicDate}</time>
          <button type="button" onClick={() => void refresh()}>
            <img src={connectedIcon} alt="" aria-hidden="true" />
            {connectionState === "connected"
              ? t("today.connection.connected")
              : t("today.connection.reconnecting")}
            <small>{t("today.connection.clinicTime")}</small>
          </button>
        </div>
      </header>

      <div className="today-kpis" aria-label={t("today.kpis.label")}>
        <button
          type="button"
          className="today-kpi primary"
          onClick={() => navigate("/reception/reviews")}
        >
          <span>{t("today.kpis.review.title")}</span>
          <img src={reviewKpiIcon} alt="" aria-hidden="true" />
          <strong>{pendingReviews.length}</strong>
          <small>{t("today.kpis.review.description")}</small>
        </button>
        <button
          type="button"
          className="today-kpi"
          onClick={() => navigate("/reception/queue")}
        >
          <span>{t("today.kpis.queue.title")}</span>
          <img src={queueKpiIcon} alt="" aria-hidden="true" />
          <strong>{activeQueueEntries.length}</strong>
          <small>{t("today.kpis.queue.description")}</small>
        </button>
        <button
          type="button"
          className="today-kpi"
          onClick={() => openCheckIn()}
        >
          <span>{t("today.kpis.arrivals.title")}</span>
          <img src={calendarKpiIcon} alt="" aria-hidden="true" />
          <strong>{approvedArrivals.length}</strong>
          <small>{t("today.kpis.arrivals.description")}</small>
        </button>
        <div className="today-kpi">
          <span>{t("today.kpis.responses.title")}</span>
          <img src={messageKpiIcon} alt="" aria-hidden="true" />
          <strong>{FOLLOW_UPS["needs-response"].length}</strong>
          <small>{t("today.kpis.responses.description")}</small>
        </div>
      </div>

      <div className="today-primary-workspace">
        <section className="today-panel today-review-panel">
          <header>
            <h2>{t("today.review.title")}</h2>
            <button type="button" onClick={() => navigate("/reception/reviews")}>
              {t("today.review.viewAll")}
            </button>
          </header>
          <div className="today-panel-subheading">
            <span>{t("today.review.subtitle")}</span>
            <div className="today-review-sort">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={isSortOpen}
                onClick={() => setIsSortOpen((current) => !current)}
              >
                {t(
                  REVIEW_SORTS.find((option) => option.value === reviewSort)
                    ?.labelKey ?? "today.review.sort.priority",
                )}
                <span aria-hidden="true">▾</span>
              </button>

              {isSortOpen && (
                <div
                  className="today-review-sort-menu"
                  role="menu"
                  aria-label={t("today.review.sort.label")}
                >
                  <strong>{t("today.review.sort.label")}</strong>
                  {REVIEW_SORTS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      role="menuitemradio"
                      aria-checked={reviewSort === option.value}
                      className={reviewSort === option.value ? "active" : ""}
                      onClick={() => {
                        setReviewSort(option.value);
                        setIsSortOpen(false);
                      }}
                    >
                      {t(option.labelKey)}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="today-review-list">
            {reviewsLoading ? (
              <p className="today-panel-state">{t("today.review.loading")}</p>
            ) : pendingReviews.length === 0 ? (
              <p className="today-panel-state">{t("today.review.empty")}</p>
            ) : (
              sortedReviews.slice(0, 5).map((booking, index) => (
                <button
                  key={booking.id}
                  type="button"
                  className={index === 0 ? "today-review-row priority" : "today-review-row"}
                  aria-label={t("today.review.quickReviewLabel", {
                    patient: booking.patientName ?? t("today.fallback.patient"),
                  })}
                  onClick={() => setSelectedReviewId(booking.id)}
                >
                  <span className="today-review-avatar">
                    {getInitials(
                      booking.patientName,
                      t("today.fallback.patient"),
                    )}
                  </span>
                  <span className="today-review-person">
                    <strong>
                      {booking.patientName ?? t("today.fallback.patient")}
                    </strong>
                    <small>
                      {booking.resourceName ?? t("today.fallback.resource")}
                    </small>
                  </span>
                  <span className="today-review-kind">
                    {booking.type === "consultation"
                      ? t("today.visitType.consultation")
                      : t("today.visitType.machine")}
                  </span>
                  <strong className="today-review-action">
                    {t("today.review.action")}
                  </strong>
                  <span className={`today-status ${booking.status.toLowerCase().replace("_", "-")}`}>
                    {booking.status === "IN_REVIEW"
                      ? t("today.bookingStatus.inReview")
                      : t("today.bookingStatus.submitted")}
                  </span>
                  <strong className="today-review-time">
                    {formatTime(booking.slotStartAt, locale, t)}
                  </strong>
                  <span className="today-review-note">
                    {getDocumentNote(booking, t)}
                  </span>
                </button>
              ))
            )}
          </div>
        </section>

        <section className="today-panel today-queue-panel">
          <header>
            <div>
              <h2>{t("today.queue.title")}</h2>
              <p>{t("today.queue.subtitle")}</p>
            </div>
            <img src={queuePanelIcon} alt="" aria-hidden="true" />
          </header>

          <div className="today-resource-list">
            {queueLoading ? (
              <p className="today-panel-state">{t("today.queue.loading")}</p>
            ) : resources.length === 0 ? (
              <p className="today-panel-state">{t("today.queue.empty")}</p>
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
                      <strong>{resource.name}</strong>
                      <em className={resource.status.toLowerCase()}>
                        {resource.status === "ONLINE"
                          ? t("today.resourceStatus.online")
                          : t("today.resourceStatus.paused")}
                      </em>
                    </span>
                    <span className="today-resource-count">
                      <small>
                        {resource.type === "DOCTOR"
                          ? t("today.resourceType.doctor")
                          : t("today.resourceType.machine")}
                      </small>
                      <strong>{waiting}</strong> {t("today.queue.waiting")}
                    </span>
                    {resource.entries.length === 0 ? (
                      <small>{t("today.queue.noActiveQueue")}</small>
                    ) : (
                      <span className="today-resource-context">
                        <small>{t("today.queue.called", { count: called })}</small>
                        <small>
                          {t("today.queue.inProgress", { count: inProgress })}
                        </small>
                      </span>
                    )}
                    {resource.status === "PAUSED" && waiting > 0 && (
                      <small className="today-resource-warning">
                        {t("today.queue.pausedWarning")}
                      </small>
                    )}
                  </button>
                );
              })
            )}
          </div>

          <button
            type="button"
            className="today-panel-link"
            onClick={() => navigate("/reception/queue")}
          >
            {t("today.queue.open")}
          </button>
        </section>
      </div>

      <div className="today-secondary-workspace">
        <section className="today-panel today-arrivals-panel">
          <header>
            <h2>{t("today.arrivals.title")}</h2>
            <button type="button" onClick={() => openCheckIn()}>
              {t("today.arrivals.viewAll")}
            </button>
          </header>
          <p>{t("today.arrivals.description")}</p>

          <div className="today-arrival-list">
            {approvedArrivals.length === 0 ? (
              <p className="today-panel-state">{t("today.arrivals.empty")}</p>
            ) : (
              approvedArrivals.slice(0, 3).map((arrival) => (
                <div key={arrival.id} className="today-arrival-row">
                  <time>{formatTime(arrival.slotStartAt, locale, t)}</time>
                  <span>
                    <strong>{arrival.patientName}</strong>
                    <small>{arrival.resourceName}</small>
                  </span>
                  <button type="button" onClick={() => openCheckIn(arrival.id)}>
                    {t("today.checkIn.shortAction")}
                  </button>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="today-panel today-followups-panel">
          <header>
            <h2>{t("today.followUps.title")}</h2>
            <img src={messagePanelIcon} alt="" aria-hidden="true" />
          </header>

          <div
            className="today-followup-tabs"
            role="tablist"
            aria-label={t("today.followUps.categories")}
          >
            <button
              type="button"
              role="tab"
              aria-selected={followUpCategory === "needs-response"}
              className={followUpCategory === "needs-response" ? "active" : ""}
              onClick={() => setFollowUpCategory("needs-response")}
            >
              {t("today.followUps.needsResponse")}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={followUpCategory === "waiting"}
              className={followUpCategory === "waiting" ? "active" : ""}
              onClick={() => setFollowUpCategory("waiting")}
            >
              {t("today.followUps.waiting")}
            </button>
          </div>

          <div className="today-followup-list">
            {followUps.map((followUp) => (
              <article key={followUp.id}>
                <header>
                  <strong>{followUp.patientName}</strong>
                  <small>
                    {t("today.followUps.minutesAgo", {
                      count: followUp.ageMinutes,
                    })}
                  </small>
                </header>
                <small>{followUp.resourceName}</small>
                <p>{t(followUp.summaryKey)}</p>
                <button
                  type="button"
                  disabled
                  title={t("today.followUps.integrationPending")}
                >
                  {t("today.followUps.openConversation")}
                </button>
              </article>
            ))}
          </div>
        </section>
      </div>

      <p className="today-quiet-footer">
        {t("today.footer")}
      </p>

      <TodayCheckInDialog
        arrivals={approvedArrivals}
        initialBookingId={selectedArrivalId}
        checkingInId={checkingInId}
        errorMessage={actionError}
        isOpen={isCheckInOpen}
        onCheckIn={checkIn}
        onClose={() => setIsCheckInOpen(false)}
      />

      {selectedReviewId && (
        <TodayQuickReview
          bookingId={selectedReviewId}
          onClose={() => setSelectedReviewId(null)}
        />
      )}
    </section>
  );
}
