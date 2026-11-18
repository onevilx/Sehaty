import { ChevronDown, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import type { TFunction } from "i18next";

import { REVIEW_FILTERS, type ReviewFilter } from "./review-data";
import {
  useReceptionReviews,
  type StaffReviewBooking,
} from "./useReceptionReviews";

type ReviewSort = "oldest" | "recent" | "appointment";

const REVIEW_SORT_OPTIONS: Array<{ value: ReviewSort; labelKey: string }> = [
  { value: "oldest", labelKey: "reviews.sort.oldest" },
  { value: "recent", labelKey: "reviews.sort.recent" },
  { value: "appointment", labelKey: "reviews.sort.appointment" },
];

function getInitials(name: string | null) {
  if (!name) return "?";

  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function formatAppointment(startAt: string | null, locale: string, fallback: string) {
  if (!startAt) return fallback;

  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(startAt));
}

function formatSubmittedAge(createdAt: string, t: TFunction<"reception">) {
  const elapsedMinutes = Math.max(
    0,
    Math.floor((Date.now() - new Date(createdAt).getTime()) / 60_000),
  );

  if (elapsedMinutes < 1) return t("reviews.sentNow");
  if (elapsedMinutes < 60)
    return t("reviews.sentMinutes", { count: elapsedMinutes });

  const elapsedHours = Math.floor(elapsedMinutes / 60);
  return t("reviews.sentHours", { count: elapsedHours });
}

function getWorkflow(booking: StaffReviewBooking): Exclude<ReviewFilter, "all"> {
  if (booking.status === "APPROVED" || booking.status === "REJECTED") {
    return "completed";
  }

  if (booking.status === "SUBMITTED") return "needs-review";

  if (
    booking.documents.some(
      (document) => document.status === "CORRECTION_REQUIRED",
    )
  ) {
    return "waiting";
  }

  if (
    booking.documents.length > 0 &&
    booking.documents.every((document) => document.status === "APPROVED")
  ) {
    return "ready";
  }

  return "in-review";
}

function getDocumentNote(booking: StaffReviewBooking, t: TFunction<"reception">) {
  const workflow = getWorkflow(booking);

  if (workflow === "completed") return t("reviews.notes.completed");

  const correction = booking.documents.find(
    (document) => document.status === "CORRECTION_REQUIRED",
  );

  if (correction) {
    return correction.correctionReason ?? t("reviews.notes.replacement");
  }

  if (workflow === "ready") return t("reviews.notes.ready");
  if (booking.status === "SUBMITTED") return t("reviews.notes.required");

  return t("reviews.notes.inProgress");
}

export default function ReceptionReviewsPage() {
  const { t, i18n } = useTranslation("reception");
  const locale = (i18n.language || "en").startsWith("ar") ? "ar-MA" : "en-MA";
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<ReviewFilter>("all");
  const [sortOrder, setSortOrder] = useState<ReviewSort>("oldest");
  const [isSortOpen, setIsSortOpen] = useState(false);
  const sortMenuRef = useRef<HTMLDivElement>(null);
  const { bookings, isLoading, errorMessage } = useReceptionReviews();
  const navigate = useNavigate();

  useEffect(() => {
    if (!isSortOpen) return;

    function closeOnOutsideClick(event: MouseEvent) {
      if (!sortMenuRef.current?.contains(event.target as Node)) {
        setIsSortOpen(false);
      }
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setIsSortOpen(false);
    }

    document.addEventListener("mousedown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);

    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isSortOpen]);

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const awaitingAction = bookings.filter(
    (booking) => getWorkflow(booking) !== "completed",
  ).length;

  const visibleRequests = bookings
    .filter((request) => {
      const matchesSearch =
        normalizedSearch === "" ||
        request.patientName?.toLowerCase().includes(normalizedSearch) ||
        request.id.toLowerCase().includes(normalizedSearch) ||
        request.resourceName?.toLowerCase().includes(normalizedSearch);

      const matchesFilter =
        activeFilter === "all" || getWorkflow(request) === activeFilter;

      return matchesSearch && matchesFilter;
    })
    .sort((left, right) => {
      const leftCompleted = getWorkflow(left) === "completed";
      const rightCompleted = getWorkflow(right) === "completed";

      if (leftCompleted !== rightCompleted) return leftCompleted ? 1 : -1;

      const submittedDifference =
        new Date(left.createdAt).getTime() -
        new Date(right.createdAt).getTime();

      if (sortOrder === "oldest") return submittedDifference;
      if (sortOrder === "recent") return -submittedDifference;

      if (left.slotStartAt && right.slotStartAt) {
        return (
          new Date(left.slotStartAt).getTime() -
          new Date(right.slotStartAt).getTime()
        );
      }

      if (left.slotStartAt !== right.slotStartAt) {
        return left.slotStartAt ? -1 : 1;
      }

      return submittedDifference;
    });

  function clearSearchAndFilters() {
    setSearchQuery("");
    setActiveFilter("all");
    setIsSortOpen(false);
  }

  return (
    <section className="review-inbox">
      <header className="review-inbox-heading">
        <div>
          <h1>{t("reviews.title")}</h1>
          <p>{t("reviews.subtitle")}</p>
        </div>

        <div className="review-connection-status">
          ✓ {t("reviews.connected")}
        </div>
      </header>

      <div className="review-work-summary">
        <span>{t("reviews.awaitingAction", { count: awaitingAction })}</span>
        <span>{t("reviews.documentFollowUps")}</span>
        <span>{t("reviews.bookingDecisions")}</span>
      </div>

      <div className="review-search-and-order">
        <label className="review-search-field">
          <span>{t("reviews.search.label")}</span>

          <span className="review-search">
            <Search size={20} aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={t("reviews.search.placeholder")}
              aria-label={t("reviews.search.placeholder")}
            />
          </span>
        </label>

        <div className="review-order-controls" ref={sortMenuRef}>
          <span className="review-order-label">{t("reviews.sort.label")}</span>

          <button
            type="button"
            className="review-sort-trigger"
            aria-haspopup="menu"
            aria-expanded={isSortOpen}
            onClick={() => setIsSortOpen((current) => !current)}
          >
            <span>
              {t(
                REVIEW_SORT_OPTIONS.find(
                  (option) => option.value === sortOrder,
                )?.labelKey ?? "reviews.sort.oldest",
              )}
            </span>
            <ChevronDown size={16} aria-hidden="true" />
          </button>

          {isSortOpen && (
            <div
              className="review-sort-menu"
              role="menu"
              aria-label={t("reviews.sort.label")}
            >
              <strong>{t("reviews.sort.label")}</strong>

              {REVIEW_SORT_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="menuitemradio"
                  aria-checked={sortOrder === option.value}
                  className={sortOrder === option.value ? "active" : ""}
                  onClick={() => {
                    setSortOrder(option.value);
                    setIsSortOpen(false);
                  }}
                >
                  {t(option.labelKey)}
                </button>
              ))}

              <button type="button" onClick={() => setIsSortOpen(false)}>
                {t("reviews.sort.close")}
              </button>
            </div>
          )}

          <button
            type="button"
            className="review-clear-filters"
            onClick={clearSearchAndFilters}
          >
            {t("reviews.clear")}
          </button>
        </div>
      </div>

      <div
        className="review-filters"
        role="group"
        aria-label={t("reviews.filters.label")}
      >
        {REVIEW_FILTERS.map((filter) => {
          const isActive = activeFilter === filter.value;

          return (
            <button
              key={filter.value}
              type="button"
              className={isActive ? "review-filter active" : "review-filter"}
              aria-pressed={isActive}
              onClick={() => setActiveFilter(filter.value)}
            >
              {t(filter.labelKey)}
            </button>
          );
        })}
      </div>

      <div className="review-request-list">
        {isLoading ? (
          <div className="review-empty-state">
            <strong>{t("reviews.states.loadingTitle")}</strong>
            <span>{t("reviews.states.loadingDescription")}</span>
          </div>
        ) : errorMessage ? (
          <div className="review-empty-state" role="alert">
            <strong>{t("reviews.states.errorTitle")}</strong>
            <span>{errorMessage}</span>
          </div>
        ) : visibleRequests.length === 0 ? (
          <div className="review-empty-state">
            <strong>{t("reviews.states.emptyTitle")}</strong>
            <span>{t("reviews.states.emptyDescription")}</span>
          </div>
        ) : (
          visibleRequests.map((request) => {
            const workflow = getWorkflow(request);
            const checkedDocuments = request.documents.filter(
              (document) => document.status === "APPROVED",
            ).length;
            const completed = workflow === "completed";

            return (
              <article key={request.id} className="review-request-row">
                <div className="review-request-primary">
                  <span className="review-patient-avatar">
                    {getInitials(request.patientName)}
                  </span>

                  <div className="review-patient-identity">
                    <strong>{request.patientName ?? t("reviews.unknownPatient")}</strong>
                    <span>{request.id.slice(0, 8).toUpperCase()}</span>
                  </div>

                  <div className="review-resource-identity">
                    <strong>{request.resourceName ?? t("reviews.unknownResource")}</strong>
                    <span>{t(`reviews.visitType.${request.type === "machine" ? "machine" : "consultation"}`)}</span>
                  </div>

                  <span
                    className={`review-status ${request.status
                      .toLowerCase()
                      .replace("_", "-")}`}
                  >
                    {t(`reviews.status.${request.status}`)}
                  </span>

                  <button
                    type="button"
                    className="review-request-action"
                    onClick={() => navigate(`/reception/reviews/${request.id}`)}
                  >
                    {completed ? t("reviews.viewReview") : t("reviews.review")}
                  </button>
                </div>

                <div className="review-request-secondary">
                  <span className={workflow === "waiting" ? "attention" : ""}>
                    {getDocumentNote(request, t)}
                  </span>

                  <strong>
                    {t("reviews.documentsChecked", {
                      checked: checkedDocuments,
                      total: request.documents.length,
                    })}
                  </strong>

                  <span>{formatAppointment(request.slotStartAt, locale, t("reviews.timeMissing"))}</span>
                  <span>{formatSubmittedAge(request.createdAt, t)}</span>
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
