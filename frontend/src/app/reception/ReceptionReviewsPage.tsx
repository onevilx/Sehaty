import {
  IdentityAvatar,
  IdentityLabel,
} from "../../components/ui/IdentityAvatar";
import { EmptyState } from "../../components/ui/EmptyState";
import { AdminSelect } from "../admin/shared/AdminControls";
import { SButton } from "../../components/ui/SButton";
import { RefreshButton } from "../../components/ui/RefreshButton";
import {
  receptionText,
  receptionLocale,
  receptionError,
  useReceptionTranslation,
} from "./reception-i18n";
import { Search } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";

import { REVIEW_FILTERS, type ReviewFilter } from "./review-data";
import {
  useReceptionReviews,
  type StaffReviewBooking,
} from "./useReceptionReviews";

type ReviewSort = "oldest" | "recent" | "appointment";

const REVIEW_SORT_OPTIONS: Array<{ value: ReviewSort; label: string }> = [
  { value: "oldest", label: "Oldest pending first" },
  { value: "recent", label: "Most recent" },
  { value: "appointment", label: "Visit date, where available" },
];

function formatAppointment(startAt: string | null, timeZone: string) {
  if (!startAt) return receptionText("Visit time not provided");

  return new Intl.DateTimeFormat(receptionLocale(), {
    timeZone,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(startAt));
}

function formatSubmittedAge(createdAt: string) {
  const elapsedMinutes = Math.max(
    0,
    Math.floor((Date.now() - new Date(createdAt).getTime()) / 60_000),
  );

  if (elapsedMinutes < 1) return receptionText("Sent just now");
  if (elapsedMinutes < 60)
    return receptionText("Sent {{count}} min", { count: elapsedMinutes });

  const elapsedHours = Math.floor(elapsedMinutes / 60);
  return receptionText("Sent {{count}} h", { count: elapsedHours });
}

function getWorkflow(
  booking: StaffReviewBooking,
): Exclude<ReviewFilter, "all"> {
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

function getDocumentNote(booking: StaffReviewBooking) {
  const workflow = getWorkflow(booking);

  if (workflow === "completed")
    return receptionText("Decision recorded · Read-only");

  const correction = booking.documents.find(
    (document) => document.status === "CORRECTION_REQUIRED",
  );

  if (correction) {
    return (
      correction.correctionReason ??
      receptionText("Waiting for a replacement document")
    );
  }

  if (workflow === "ready")
    return receptionText("All required documents checked");
  if (booking.status === "SUBMITTED")
    return receptionText("Required documents need review");

  return receptionText("Document review in progress");
}

function getStatusLabel(status: StaffReviewBooking["status"]) {
  if (status === "IN_REVIEW") return receptionText("In review");
  if (status === "SUBMITTED") return receptionText("Submitted");
  if (status === "APPROVED") return receptionText("Approved");
  return receptionText("Rejected");
}

function formatVisitType(type: string) {
  return type === "machine"
    ? receptionText("Machine booking")
    : receptionText("Consultation");
}

export default function ReceptionReviewsPage() {
  const { timeZone } = useReceptionTranslation();
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<ReviewFilter>("all");
  const [sortOrder, setSortOrder] = useState<ReviewSort>("oldest");
  const { bookings, isLoading, errorMessage, refresh } = useReceptionReviews();
  const navigate = useNavigate();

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
  }

  return (
    <section className="review-inbox">
      <header className="review-inbox-heading">
        <div>
          <h1>{receptionText("Review Inbox")}</h1>
          <p>
            {receptionText(
              "Review booking requests and verify required documents.",
            )}
          </p>
        </div>

        <RefreshButton loading={isLoading} onClick={refresh} />
      </header>

      <div className="review-work-summary">
        <span>
          {awaitingAction} {receptionText("awaiting action")}
        </span>
        <span>{receptionText("Document follow-ups")}</span>
        <span>{receptionText("Booking decisions")}</span>
      </div>

      <div className="review-search-and-order">
        <label className="review-search-field">
          <span>{receptionText("Find a request")}</span>

          <span className="review-search">
            <Search size={20} aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={receptionText("Patient name or booking reference")}
            />
          </span>
        </label>

        <div className="review-order-controls">
          <span className="review-order-label">
            {receptionText("Sort requests")}
          </span>

          <AdminSelect
            label={receptionText("Sort requests")}
            value={sortOrder}
            onChange={(value) => setSortOrder(value as ReviewSort)}
            sorted
            options={REVIEW_SORT_OPTIONS.map((option) => ({
              ...option,
              label: receptionText(option.label),
            }))}
            className="reception-select"
          />

          <SButton
            variant="ghost"
            type="button"
            className="review-clear-filters"
            onClick={clearSearchAndFilters}
          >
            {receptionText("Clear search & filters")}
          </SButton>
        </div>
      </div>

      <div
        className="review-filters"
        role="group"
        aria-label={receptionText("Filter review requests")}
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
              {receptionText(filter.label)}
            </button>
          );
        })}
      </div>

      <div className="review-request-list">
        {isLoading ? (
          <div className="review-empty-state">
            <strong>{receptionText("Loading review requests")}</strong>
            <span>
              {receptionText("Please wait while the review inbox is updated.")}
            </span>
          </div>
        ) : errorMessage ? (
          <div className="review-empty-state" role="alert">
            <strong>{receptionText("Unable to load review requests")}</strong>
            <span>{receptionError(errorMessage)}</span>
          </div>
        ) : visibleRequests.length === 0 ? (
          <EmptyState
            density="compact"
            title={receptionText(bookings.length ? "No review requests found" : "No review requests yet")}
            message={bookings.length
              ? receptionText("Try changing your search or selected filter.")
              : undefined}
            action={normalizedSearch || activeFilter !== "all"
              ? { label: receptionText("Clear search & filters"), onClick: clearSearchAndFilters }
              : undefined}
          />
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
                  <IdentityAvatar
                    name={request.patientName}
                    src={request.patientAvatarUrl}
                    size={40}
                  />

                  <div className="review-patient-identity">
                    <strong>
                      {request.patientName ?? receptionText("Unknown patient")}
                    </strong>
                    <span>{request.id.slice(0, 8).toUpperCase()}</span>
                  </div>

                  <div className="review-resource-identity">
                    <strong>
                      <IdentityLabel
                        name={request.resourceName}
                        src={request.resourceAvatarUrl}
                        type={request.resourceType}
                        size={24}
                      >
                        {request.resourceName ??
                          receptionText("Unknown resource")}
                      </IdentityLabel>
                    </strong>
                    <span>{formatVisitType(request.type)}</span>
                  </div>

                  <span
                    className={`review-status ${request.status
                      .toLowerCase()
                      .replace("_", "-")}`}
                  >
                    {getStatusLabel(request.status)}
                  </span>

                  <SButton
                    variant="primary"
                    type="button"
                    className="review-request-action"
                    onClick={() => navigate(`/reception/reviews/${request.id}`)}
                  >
                    {completed
                      ? receptionText("View review")
                      : receptionText("Review")}
                  </SButton>
                </div>

                <div className="review-request-secondary">
                  <span className={workflow === "waiting" ? "attention" : ""}>
                    {getDocumentNote(request)}
                  </span>

                  <strong>
                    {receptionText(
                      "{{checked}} of {{total}} documents checked",
                      {
                        checked: checkedDocuments,
                        total: request.documents.length,
                      },
                    )}
                  </strong>

                  <span>
                    {formatAppointment(request.slotStartAt, timeZone)}
                  </span>
                  <span>{formatSubmittedAge(request.createdAt)}</span>
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}

