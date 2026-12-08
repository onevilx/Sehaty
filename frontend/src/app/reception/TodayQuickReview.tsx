import {
  IdentityAvatar,
  IdentityLabel,
} from "../../components/ui/IdentityAvatar";
import { ShellIcon } from "../../components/layout/ShellIcon";
import {
  receptionText,
  receptionLocale,
  receptionStatus,
  receptionError,
  useReceptionTranslation,
} from "./reception-i18n";
import { FileText } from "lucide-react";
import { SButtonLink } from "../../components/ui/SButton";

import { useBookingReview } from "./useBookingReview";

interface TodayQuickReviewProps {
  bookingId: string;
  onClose: () => void;
}

function formatDateTime(value: string | null, timeZone: string) {
  if (!value) return receptionText("Requested time pending");

  return new Intl.DateTimeFormat(receptionLocale(), {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone,
  }).format(new Date(value));
}

function formatLabel(value: string) {
  return receptionStatus(value);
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

export function TodayQuickReview({
  bookingId,
  onClose,
}: TodayQuickReviewProps) {
  const { timeZone, clinicName } = useReceptionTranslation();
  const { review, isLoading, errorMessage } = useBookingReview(bookingId);

  const patientName = review?.patient?.fullName ?? receptionText("Patient");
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
          <h2 id="today-quick-review-title">{receptionText("Quick Review")}</h2>
          <button
            type="button"
            className="shell-icon-button"
            aria-label={receptionText("Close quick review")}
            onClick={onClose}
          >
            <ShellIcon name="close" />
          </button>
        </header>

        <div className="today-quick-review-scroll">
          {isLoading ? (
            <p className="today-panel-state">
              {receptionText("Loading booking details…")}
            </p>
          ) : errorMessage || !review ? (
            <div className="today-quick-review-error" role="alert">
              <strong>
                {receptionText("Booking details could not be loaded")}
              </strong>
              <p>
                {receptionError(errorMessage) ||
                  receptionText("This review is unavailable.")}
              </p>
            </div>
          ) : (
            <>
              <section className="today-quick-booking">
                <div className="today-quick-patient">
                  <IdentityAvatar
                    name={patientName}
                    src={review.patient?.avatarUrl}
                    size={48}
                  />
                  <div>
                    <h3>{patientName}</h3>
                    <small>{review.booking.id.slice(0, 8).toUpperCase()}</small>
                  </div>
                </div>

                <div className="today-quick-visit">
                  <strong>
                    <IdentityLabel
                      name={review.resource.name}
                      src={review.resource.avatarUrl}
                      type={review.resource.type}
                      size={24}
                    />
                  </strong>
                  <span>{formatLabel(review.booking.type)}</span>
                  <time>
                    {formatDateTime(review.slot?.startAt ?? null, timeZone)}
                  </time>
                  <small>{clinicName}</small>
                  <em>{formatLabel(review.booking.status)}</em>
                </div>
              </section>

              <section className="today-quick-documents">
                <h3>{receptionText("Required documents")}</h3>
                <p>
                  {receptionText(
                    "Check each file before making the booking decision.",
                  )}
                </p>

                {review.documents.length === 0 ? (
                  <div className="today-quick-document missing">
                    <FileText size={18} aria-hidden="true" />
                    <span>
                      <strong>{receptionText("No documents uploaded")}</strong>
                      <small>
                        {receptionText(
                          "Required files must be reviewed in the full workspace.",
                        )}
                      </small>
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
                        <em className={state.className}>
                          {receptionText(state.label)}
                        </em>
                      </div>
                    );
                  })
                )}
              </section>

              <div className="today-quick-readiness">
                <p>
                  {hasCorrectionIssue
                    ? receptionText(
                        "Approval is unavailable until the document issue is resolved.",
                      )
                    : allDocumentsAccepted
                      ? receptionText(
                          "Document checks are complete. Continue to the full review for the final decision.",
                        )
                      : receptionText(
                          "Complete the document checks before making the booking decision.",
                        )}
                </p>
                <SButtonLink
                  className="today-primary-button"
                  to={`/reception/reviews/${review.booking.id}`}
                >
                  {receptionText("Open full review")}
                </SButtonLink>
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}

