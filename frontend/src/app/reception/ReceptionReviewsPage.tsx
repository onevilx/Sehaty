import { useState } from "react";
import { Search } from "lucide-react";
import { useNavigate } from "react-router";
import {
  REVIEW_FILTERS,
  REVIEW_REQUESTS,
  type ReviewFilter,
} from "./review-data";

export default function ReceptionReviewsPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<ReviewFilter>("all");

  const navigate = useNavigate();
  const normalizedSearch = searchQuery.trim().toLowerCase();

  const visibleRequests = REVIEW_REQUESTS.filter((request) => {
    const matchesSearch =
      normalizedSearch === "" ||
      request.patientName.toLowerCase().includes(normalizedSearch) ||
      request.reference.toLowerCase().includes(normalizedSearch) ||
      request.resourceName.toLowerCase().includes(normalizedSearch);

    const matchesFilter =
      activeFilter === "all" || request.workflow === activeFilter;

    return matchesSearch && matchesFilter;
  });
  return (
    <section className="review-inbox">
      <header className="review-inbox-heading">
        <div>
          <h1>Review Inbox</h1>
          <p>Review booking requests and verify required documents.</p>
        </div>

        <div className="review-connection-status">
          <span aria-hidden="true" />
          Connected
        </div>
      </header>

      <div className="review-work-summary">
        <span>{REVIEW_REQUESTS.length} awaiting action</span>
        <span>Document follow-ups</span>
        <span>Booking decisions</span>
      </div>
      <div className="review-toolbar">
        <label className="review-search">
          <Search size={20} aria-hidden="true" />

          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search by patient or booking reference"
            aria-label="Search review requests"
          />
        </label>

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
      </div>
      <div className="review-request-list">
        {visibleRequests.length === 0 ? (
          <div className="review-empty-state">
            <strong>No review requests found</strong>
            <span>Try changing your search or selected filter.</span>
          </div>
        ) : (
          visibleRequests.map((request) => {
            return (
              <article
                key={request.id}
                className="review-request-row"
              >
                <div className="review-request-primary">
                  <span className="review-patient-avatar">
                    {request.initials}
                  </span>

                  <div className="review-patient-identity">
                    <strong>{request.patientName}</strong>
                    <span>
                      {request.reference} · {request.resourceName}
                    </span>
                  </div>

                  <span
                    className={
                      request.status === "In review"
                        ? "review-status in-review"
                        : "review-status submitted"
                    }
                  >
                    {request.status}
                  </span>

                  <button
                    type="button"
                    className="review-request-action"
                    onClick={() => navigate(`/reception/reviews/${request.id}`)}
                  >
                    Review
                  </button>
                </div>

                <div className="review-request-secondary">
                  <span>{request.documentNote}</span>

                  <strong>
                    {request.checkedDocuments} of {request.totalDocuments}{" "}
                    documents checked
                  </strong>

                  <span>{request.appointmentTime}</span>
                  <span>{request.submittedAgo}</span>
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
