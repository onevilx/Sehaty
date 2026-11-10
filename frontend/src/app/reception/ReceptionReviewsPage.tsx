import { useState } from "react";
import { Search } from "lucide-react";

type ReviewFilter = "all" | "needs-review" | "in-review" | "waiting" | "ready";

const REVIEW_FILTERS: Array<{
  label: string;
  value: ReviewFilter;
}> = [
  { label: "All requests", value: "all" },
  { label: "Needs review", value: "needs-review" },
  { label: "In review", value: "in-review" },
  { label: "Waiting on patient", value: "waiting" },
  { label: "Ready", value: "ready" },
];

export default function ReceptionReviewsPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<ReviewFilter>("all");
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
        <span>6 awaiting action</span>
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
    </section>
  );
}
