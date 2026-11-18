import { FileText, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import type { TFunction } from "i18next";

import { useBookingReview } from "./useBookingReview";

interface TodayQuickReviewProps {
  bookingId: string;
  onClose: () => void;
}

function formatDateTime(
  value: string | null,
  locale: string,
  t: TFunction<"reception">,
) {
  if (!value) return t("today.quickReview.timePending");

  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Africa/Casablanca",
  }).format(new Date(value));
}

function formatLabel(
  value: string,
  t: TFunction<"reception">,
) {
  const fallback = value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");

  return t(`today.labels.${value.toLowerCase()}`, { defaultValue: fallback });
}

function getDocumentState(status: string, t: TFunction<"reception">) {
  if (status === "APPROVED") {
    return {
      label: t("today.quickReview.documentState.accepted"),
      className: "accepted",
    };
  }

  if (status === "CORRECTION_REQUIRED") {
    return {
      label: t("today.quickReview.documentState.correction"),
      className: "correction",
    };
  }

  return {
    label: t("today.quickReview.documentState.pending"),
    className: "pending",
  };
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
  const { t, i18n } = useTranslation("reception");
  const { review, isLoading, errorMessage } = useBookingReview(bookingId);
  const locale = (i18n.language || "en").startsWith("ar")
    ? "ar-MA"
    : "en-GB";

  const patientName =
    review?.patient?.fullName ?? t("today.fallback.patient");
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
          <h2 id="today-quick-review-title">
            {t("today.quickReview.title")}
          </h2>
          <button
            type="button"
            className="today-icon-button"
            aria-label={t("today.quickReview.close")}
            onClick={onClose}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        <div className="today-quick-review-scroll">
          {isLoading ? (
            <p className="today-panel-state">
              {t("today.quickReview.loading")}
            </p>
          ) : errorMessage || !review ? (
            <div className="today-quick-review-error" role="alert">
              <strong>{t("today.quickReview.errorTitle")}</strong>
              <p>{errorMessage ?? t("today.quickReview.errorDescription")}</p>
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
                  <span>{formatLabel(review.booking.type, t)}</span>
                  <time>
                    {formatDateTime(review.slot?.startAt ?? null, locale, t)}
                  </time>
                  <small>{t("layout.clinicName")}</small>
                  <em>{formatLabel(review.booking.status, t)}</em>
                </div>
              </section>

              <section className="today-quick-documents">
                <h3>{t("today.quickReview.documentsTitle")}</h3>
                <p>{t("today.quickReview.documentsDescription")}</p>

                {review.documents.length === 0 ? (
                  <div className="today-quick-document missing">
                    <FileText size={18} aria-hidden="true" />
                    <span>
                      <strong>{t("today.quickReview.noDocuments")}</strong>
                      <small>{t("today.quickReview.noDocumentsHelp")}</small>
                    </span>
                  </div>
                ) : (
                  review.documents.map((document) => {
                    const state = getDocumentState(document.status, t);

                    return (
                      <div key={document.id} className="today-quick-document">
                        <FileText size={18} aria-hidden="true" />
                        <span>
                          <strong>{formatLabel(document.docType, t)}</strong>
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
                    ? t("today.quickReview.readiness.correction")
                    : allDocumentsAccepted
                      ? t("today.quickReview.readiness.complete")
                      : t("today.quickReview.readiness.pending")}
                </p>
                <Link
                  className="today-primary-button"
                  to={`/reception/reviews/${review.booking.id}`}
                >
                  {t("today.quickReview.openFullReview")}
                </Link>
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
