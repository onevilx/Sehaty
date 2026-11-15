import { ChevronDown, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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

function getInitials(name: string | null) {
  if (!name) return "?";

  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function formatAppointment(startAt: string | null) {
  if (!startAt) return "Visit time not provided";

  return new Intl.DateTimeFormat(undefined, {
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

  if (elapsedMinutes < 1) return "Sent just now";
  if (elapsedMinutes < 60) return `Sent ${elapsedMinutes} min`;

  const elapsedHours = Math.floor(elapsedMinutes / 60);
  return `Sent ${elapsedHours} h`;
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

function getDocumentNote(booking: StaffReviewBooking) {
  const workflow = getWorkflow(booking);

  if (workflow === "completed") return "Decision recorded · Read-only";

  const correction = booking.documents.find(
    (document) => document.status === "CORRECTION_REQUIRED",
  );

  if (correction) {
    return correction.correctionReason ?? "Waiting for a replacement document";
  }

  if (workflow === "ready") return "All required documents checked";
  if (booking.status === "SUBMITTED") return "Required documents need review";

  return "Document review in progress";
}

function getStatusLabel(status: StaffReviewBooking["status"]) {
  if (status === "IN_REVIEW") return "In review";
  if (status === "SUBMITTED") return "Submitted";
  if (status === "APPROVED") return "Approved";
  return "Rejected";
}

function formatVisitType(type: string) {
  return type === "machine" ? "Machine booking" : "Consultation";
}

export default function ReceptionReviewsPage() {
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
          <h1>Review Inbox</h1>
          <p>Review booking requests and verify required documents.</p>
        </div>

        <div className="review-connection-status">✓ Connected</div>
      </header>

      <div className="review-work-summary">
        <span>{awaitingAction} awaiting action</span>
        <span>Document follow-ups</span>
        <span>Booking decisions</span>
      </div>

      <div className="review-search-and-order">
        <label className="review-search-field">
          <span>Find a request</span>

          <span className="review-search">
            <Search size={20} aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Patient name or booking reference"
            />
          </span>
        </label>

        <div className="review-order-controls" ref={sortMenuRef}>
          <span className="review-order-label">Sort requests</span>

          <button
            type="button"
            className="review-sort-trigger"
            aria-haspopup="menu"
            aria-expanded={isSortOpen}
            onClick={() => setIsSortOpen((current) => !current)}
          >
            <span>
              {REVIEW_SORT_OPTIONS.find((option) => option.value === sortOrder)
                ?.label ?? "Oldest pending first"}
            </span>
            <ChevronDown size={16} aria-hidden="true" />
          </button>

          {isSortOpen && (
            <div
              className="review-sort-menu"
              role="menu"
              aria-label="Sort requests"
            >
              <strong>Sort requests</strong>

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
                  {option.label}
                </button>
              ))}

              <button type="button" onClick={() => setIsSortOpen(false)}>
                Close
              </button>
            </div>
          )}

          <button
            type="button"
            className="review-clear-filters"
            onClick={clearSearchAndFilters}
          >
            Clear search &amp; filters
          </button>
        </div>
      </div>

      <div
        className="review-filters"
        role="group"
        aria-label="Filter review requests"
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
              {filter.label}
            </button>
          );
        })}
      </div>

      <div className="review-request-list">
        {isLoading ? (
          <div className="review-empty-state">
            <strong>Loading review requests</strong>
            <span>Please wait while the review inbox is updated.</span>
          </div>
        ) : errorMessage ? (
          <div className="review-empty-state" role="alert">
            <strong>Unable to load review requests</strong>
            <span>{errorMessage}</span>
          </div>
        ) : visibleRequests.length === 0 ? (
          <div className="review-empty-state">
            <strong>No review requests found</strong>
            <span>Try changing your search or selected filter.</span>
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
                    <strong>{request.patientName ?? "Unknown patient"}</strong>
                    <span>{request.id.slice(0, 8).toUpperCase()}</span>
                  </div>

                  <div className="review-resource-identity">
                    <strong>{request.resourceName ?? "Unknown resource"}</strong>
                    <span>{formatVisitType(request.type)}</span>
                  </div>

                  <span
                    className={`review-status ${request.status
                      .toLowerCase()
                      .replace("_", "-")}`}
                  >
                    {getStatusLabel(request.status)}
                  </span>

                  <button
                    type="button"
                    className="review-request-action"
                    onClick={() => navigate(`/reception/reviews/${request.id}`)}
                  >
                    {completed ? "View review" : "Review"}
                  </button>
                </div>

                <div className="review-request-secondary">
                  <span className={workflow === "waiting" ? "attention" : ""}>
                    {getDocumentNote(request)}
                  </span>

                  <strong>
                    {checkedDocuments} of {request.documents.length}{" "}
                    {request.documents.length === 1 ? "document" : "documents"}{" "}
                    checked
                  </strong>

                  <span>{formatAppointment(request.slotStartAt)}</span>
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
