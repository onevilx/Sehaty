import { FileText, X } from "lucide-react";
import { Link } from "react-router";

import { useBookingReview } from "./useBookingReview";

interface TodayQuickReviewProps {
  bookingId: string;
  onClose: () => void;
}

function formatDateTime(value: string | null) {
  if (!value) return "Requested time pending";

  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Africa/Casablanca",
  }).format(new Date(value));
}

function formatLabel(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function getDocumentState(status: string) {
  if (status === "APPROVED") {
    return { label: "Accepted", className: "accepted" };
  }

  if (status === "CORRECTION_REQUIRED") {
    return { label: "Needs correction", className: "correction" };
  }

  return { label: "Pending review", className: "pending" };
}

function getInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

export function TodayQuickReview({
  bookingId,
  onClose,
}: TodayQuickReviewProps) {
  const { review, isLoading, errorMessage } = useBookingReview(bookingId);

  const patientName = review?.patient?.fullName ?? "Patient";
  const allDocumentsAccepted =
    Boolean(review?.documents.length) &&
    review?.documents.every((document) => document.status === "APPROVED");
  const hasCorrectionIssue = review?.documents.some(
    (document) => document.status === "CORRECTION_REQUIRED",
  );

  return (
    <div className="today-quick-review-backdrop" onMouseDown={onClose}>
      <aside
        className="today-quick-review"
        role="dialog"
        aria-modal="true"
        aria-labelledby="today-quick-review-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header>
          <h2 id="today-quick-review-title">Quick Review</h2>
          <button
            type="button"
            className="today-icon-button"
            aria-label="Close quick review"
            onClick={onClose}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        <div className="today-quick-review-scroll">
          {isLoading ? (
            <p className="today-panel-state">Loading booking details…</p>
          ) : errorMessage || !review ? (
            <div className="today-quick-review-error" role="alert">
              <strong>Booking details could not be loaded</strong>
              <p>{errorMessage ?? "This review is unavailable."}</p>
            </div>
          ) : (
            <>
              <section className="today-quick-booking">
                <div className="today-quick-patient">
                  <span>{getInitials(patientName)}</span>
                  <div>
                    <h3>{patientName}</h3>
                    <small>{review.booking.id.slice(0, 8).toUpperCase()}</small>
                  </div>
                </div>

                <div className="today-quick-visit">
                  <strong>{review.resource.name}</strong>
                  <span>{formatLabel(review.booking.type)}</span>
                  <time>{formatDateTime(review.slot?.startAt ?? null)}</time>
                  <small>Maârif Medical</small>
                  <em>{formatLabel(review.booking.status)}</em>
                </div>
              </section>

              <section className="today-quick-documents">
                <h3>Required documents</h3>
                <p>Check each file before making the booking decision.</p>

                {review.documents.length === 0 ? (
                  <div className="today-quick-document missing">
                    <FileText size={18} aria-hidden="true" />
                    <span>
                      <strong>No documents uploaded</strong>
                      <small>Required files must be reviewed in the full workspace.</small>
                    </span>
                  </div>
                ) : (
                  review.documents.map((document) => {
                    const state = getDocumentState(document.status);

                    return (
                      <div key={document.id} className="today-quick-document">
                        <FileText size={18} aria-hidden="true" />
                        <span>
                          <strong>{formatLabel(document.docType)}</strong>
                          <small>{document.fileName}</small>
                          {document.correctionReason && (
                            <small className="today-quick-correction-reason">
                              {document.correctionReason}
                            </small>
                          )}
                        </span>
                        <em className={state.className}>{state.label}</em>
                      </div>
                    );
                  })
                )}
              </section>

              <div className="today-quick-readiness">
                <p>
                  {hasCorrectionIssue
                    ? "Approval is unavailable until the document issue is resolved."
                    : allDocumentsAccepted
                      ? "Document checks are complete. Continue to the full review for the final decision."
                      : "Complete the document checks before making the booking decision."}
                </p>
                <Link
                  className="today-primary-button"
                  to={`/reception/reviews/${review.booking.id}`}
                >
                  Open full review
                </Link>
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
