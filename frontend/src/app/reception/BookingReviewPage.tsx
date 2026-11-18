import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Expand,
  FileText,
  MessageSquareWarning,
  RotateCw,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { useSocket } from "../../hooks/useSocket";
import { useReceptionReviews } from "./useReceptionReviews";

import { useBookingReview } from "./useBookingReview";

import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

type DocumentReviewStatus = "pending" | "accepted" | "correction";

interface DocumentReviewState {
  status: DocumentReviewStatus;
  reason?: string;
}

interface DocumentPreviewResponse {
  url: string;
  expiresInSeconds: number;
}

type BookingDecision = "approved" | "rejected" | null;
type PdfFitMode = "manual" | "width" | "page";

function getInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function formatDateTime(value: string | null, locale: string, fallback: string) {
  if (!value) return fallback;

  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function initialDocumentReview(
  status: string,
  reason: string | null,
): DocumentReviewState {
  if (status === "APPROVED") return { status: "accepted" };

  if (status === "CORRECTION_REQUIRED") {
    return { status: "correction", reason: reason ?? undefined };
  }

  return { status: "pending" };
}

function documentStatusKey(status: DocumentReviewStatus) {
  if (status === "accepted") return "bookingReview.documentStatus.accepted";
  if (status === "correction") return "bookingReview.documentStatus.correction";
  return "bookingReview.documentStatus.pending";
}
function getFileTypeKey(mimeType: string) {
  if (mimeType === "application/pdf") return "PDF";
  if (mimeType.startsWith("image/")) return "bookingReview.fileType.image";

  if (
    mimeType ===
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    return "DOCX";
  }

  return "bookingReview.fileType.file";
}

const MIN_PDF_SCALE = 0.6;
const MAX_PDF_SCALE = 2;
const PDF_SCALE_STEP = 0.2;

export default function BookingReviewPage() {
  const { t, i18n } = useTranslation("reception");
  const navigate = useNavigate();
  const locale = i18n.resolvedLanguage === "ar" ? "ar-MA" : "en-GB";
  const timeNotAssigned = t("bookingReview.fallback.timeNotAssigned");
  const { bookingId } = useParams<{ bookingId: string }>();
  const { review, isLoading, errorMessage, refreshReview } =
    useBookingReview(bookingId);
  const { bookings } = useReceptionReviews();
  const socket = useSocket();
  const [selectedDocumentId, setSelectedDocumentId] = useState("");
  const [documentReviews, setDocumentReviews] = useState<
    Record<string, DocumentReviewState>
  >({});
  const [showCorrectionForm, setShowCorrectionForm] = useState(false);
  const [correctionReason, setCorrectionReason] = useState("");
  const [showRejectForm, setShowRejectForm] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [bookingDecision, setBookingDecision] = useState<BookingDecision>(null);
  const authenticatedRequest = useAuthenticatedRequest();
  const [isSaving, setIsSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [isSocketConnected, setIsSocketConnected] = useState(socket.connected);
  const currentReviewIndex = bookings.findIndex(
    (booking) => booking.id === bookingId,
  );

  const previousReview =
    currentReviewIndex > 0 ? bookings[currentReviewIndex - 1] : undefined;

  const nextReview =
    currentReviewIndex >= 0 ? bookings[currentReviewIndex + 1] : undefined;
  const [pageNumber, setPageNumber] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [pdfScale, setPdfScale] = useState(1);
  const [pdfRotation, setPdfRotation] = useState(0);
  const previewStageRef = useRef<HTMLDivElement>(null);
  const [pdfFitMode, setPdfFitMode] = useState<PdfFitMode>("manual");
  const [previewSize, setPreviewSize] = useState({ width: 0, height: 0 });
  const [pdfPageSize, setPdfPageSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    setPageNumber(1);
    setPageCount(0);
    setPdfScale(1);
    setPdfRotation(0);
    setPdfFitMode("manual");
    setPdfPageSize({ width: 0, height: 0 });
  }, [selectedDocumentId]);
  useEffect(() => {
    if (!review) return;

    setSelectedDocumentId(review.documents[0]?.id ?? "");
    setDocumentReviews(
      Object.fromEntries(
        review.documents.map((document) => [
          document.id,
          initialDocumentReview(document.status, document.correctionReason),
        ]),
      ),
    );
    setShowCorrectionForm(false);
    setCorrectionReason("");
    setShowRejectForm(false);
    setRejectionReason("");
    setBookingDecision(null);
  }, [review]);

  useEffect(() => {
    const stage = previewStageRef.current;
    if (!stage) return;

    const measureStage = () => {
      const styles = getComputedStyle(stage);
      const horizontalPadding =
        Number.parseFloat(styles.paddingLeft) +
        Number.parseFloat(styles.paddingRight);
      const verticalPadding =
        Number.parseFloat(styles.paddingTop) +
        Number.parseFloat(styles.paddingBottom);

      setPreviewSize({
        width: Math.max(0, stage.clientWidth - horizontalPadding),
        height: Math.max(0, stage.clientHeight - verticalPadding),
      });
    };

    measureStage();

    const observer = new ResizeObserver(measureStage);
    observer.observe(stage);

    return () => observer.disconnect();
  }, [review?.booking.id]);

  useEffect(() => {
    const handleConnect = () => setIsSocketConnected(true);
    const handleDisconnect = () => setIsSocketConnected(false);

    setIsSocketConnected(socket.connected);
    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
    };
  }, [socket]);

  const selectedDocumentForPreview =
    review?.documents.find((document) => document.id === selectedDocumentId) ??
    review?.documents[0] ??
    null;
  useEffect(() => {
    let isCancelled = false;
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;

    async function loadDocumentPreview(showLoading = true) {
      if (!review || !selectedDocumentForPreview) {
        setPreviewUrl(null);
        setPreviewError(null);
        return;
      }

      if (showLoading) {
        setIsPreviewLoading(true);
      }

      setPreviewError(null);

      try {
        const preview = await authenticatedRequest<DocumentPreviewResponse>(
          `/booking/${review.booking.id}/staff/documents/${selectedDocumentForPreview.id}`,
        );

        if (isCancelled) return;

        setPreviewUrl(preview.url);

        // Request a new URL 30 seconds before the current one expires.
        const refreshDelay = Math.max(
          (preview.expiresInSeconds - 30) * 1000,
          1000,
        );

        refreshTimer = setTimeout(() => {
          void loadDocumentPreview(false);
        }, refreshDelay);
      } catch (error) {
        if (!isCancelled) {
          setPreviewUrl(null);
          setPreviewError(
            error instanceof Error
              ? error.message
              : t("bookingReview.errors.preview"),
          );
        }
      } finally {
        if (!isCancelled && showLoading) {
          setIsPreviewLoading(false);
        }
      }
    }

    void loadDocumentPreview();

    return () => {
      isCancelled = true;

      if (refreshTimer) {
        clearTimeout(refreshTimer);
      }
    };
  }, [authenticatedRequest, review, selectedDocumentForPreview, t]);
  if (isLoading) {
    return (
      <section className="booking-review booking-review-message">
        <p>{t("bookingReview.states.loading")}</p>
      </section>
    );
  }

  if (errorMessage || !review) {
    return (
      <section className="booking-review booking-review-message">
        <button
          type="button"
          className="booking-review-back"
          onClick={() => navigate("/reception/reviews")}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          {t("bookingReview.back")}
        </button>
        <p>{errorMessage ?? t("bookingReview.states.notFound")}</p>
      </section>
    );
  }

  const patientName = review.patient?.fullName ?? t("bookingReview.fallback.unknownPatient");
  const bookingReference = review.booking.id.slice(0, 8).toUpperCase();
  const requiredDocuments = review.documents.map((document) => ({
    ...document,
    name: t(`bookingReview.documentType.${document.docType}`, {
      defaultValue: document.docType.replaceAll("_", " "),
    }),
  }));
  const selectedDocument =
    requiredDocuments.find((document) => document.id === selectedDocumentId) ??
    requiredDocuments[0];
  const reviewedCount = requiredDocuments.filter((document) => {
    const status = documentReviews[document.id]?.status ?? "pending";
    return status !== "pending";
  }).length;
  const allDocumentsAccepted =
    requiredDocuments.length > 0 &&
    requiredDocuments.every(
      (document) => documentReviews[document.id]?.status === "accepted",
    );
  const hasCorrectionRequests = requiredDocuments.some(
    (document) => documentReviews[document.id]?.status === "correction",
  );
  const selectedDocumentStatus = selectedDocument
    ? (documentReviews[selectedDocument.id]?.status ?? "pending")
    : "pending";
  const isPdfDocument =
    selectedDocument?.mimeType === "application/pdf";
  const isPdfRotatedSideways = pdfRotation % 180 !== 0;
  const naturalPageWidth = isPdfRotatedSideways
    ? pdfPageSize.height
    : pdfPageSize.width;
  const naturalPageHeight = isPdfRotatedSideways
    ? pdfPageSize.width
    : pdfPageSize.height;
  const fitWidthScale =
    naturalPageWidth > 0 && previewSize.width > 0
      ? Math.min(MAX_PDF_SCALE, previewSize.width / naturalPageWidth)
      : 1;
  const fitPageScale =
    naturalPageWidth > 0 &&
    naturalPageHeight > 0 &&
    previewSize.width > 0 &&
    previewSize.height > 0
      ? Math.min(
          MAX_PDF_SCALE,
          previewSize.width / naturalPageWidth,
          previewSize.height / naturalPageHeight,
        )
      : 1;
  const effectivePdfScale =
    pdfFitMode === "width"
      ? fitWidthScale
      : pdfFitMode === "page"
        ? fitPageScale
        : pdfScale;

  async function acceptSelectedDocument() {
    if (!selectedDocument || isSaving) return;

    setIsSaving(true);
    setActionError(null);

    try {
      // Document review is only permitted while the booking is IN_REVIEW.
      if (review.booking.status === "SUBMITTED") {
        await authenticatedRequest(`/booking/${review.booking.id}/actions`, {
          method: "POST",
          body: JSON.stringify({
            action: "start_review",
            expectedStatus: "SUBMITTED",
          }),
        });
      }

      await authenticatedRequest(
        `/booking/${review.booking.id}/staff/documents/${selectedDocument.id}/review`,
        {
          method: "POST",
          body: JSON.stringify({
            action: "accept",
            expectedVersion: selectedDocument.reviewVersion,
          }),
        },
      );

      setDocumentReviews((currentReviews) => ({
        ...currentReviews,
        [selectedDocument.id]: {
          status: "accepted",
        },
      }));

      refreshReview();
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : t("bookingReview.errors.acceptDocument"),
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function submitCorrectionRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const reason = correctionReason.trim();

    if (!selectedDocument || reason.length < 3 || isSaving) {
      return;
    }

    setIsSaving(true);
    setActionError(null);

    try {
      if (review.booking.status === "SUBMITTED") {
        await authenticatedRequest(`/booking/${review.booking.id}/actions`, {
          method: "POST",
          body: JSON.stringify({
            action: "start_review",
            expectedStatus: "SUBMITTED",
          }),
        });
      }

      await authenticatedRequest(
        `/booking/${review.booking.id}/staff/documents/${selectedDocument.id}/review`,
        {
          method: "POST",
          body: JSON.stringify({
            action: "request_correction",
            reason,
            expectedVersion: selectedDocument.reviewVersion,
          }),
        },
      );

      setDocumentReviews((currentReviews) => ({
        ...currentReviews,
        [selectedDocument.id]: {
          status: "correction",
          reason,
        },
      }));

      setShowCorrectionForm(false);
      setCorrectionReason("");
      refreshReview();
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : t("bookingReview.errors.requestCorrection"),
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function approveBooking() {
    if (!allDocumentsAccepted || isSaving) return;

    setIsSaving(true);
    setActionError(null);

    try {
      await authenticatedRequest(`/reviews/${review.booking.id}/action`, {
        method: "POST",
        body: JSON.stringify({
          action: "approve",
        }),
      });

      setBookingDecision("approved");
      setShowRejectForm(false);
      setRejectionReason("");
      refreshReview();
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : t("bookingReview.errors.approveBooking"),
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function rejectBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const reason = rejectionReason.trim();

    if (reason.length < 3 || isSaving) return;

    setIsSaving(true);
    setActionError(null);

    try {
      // A submitted booking must enter review before it can be rejected.
      if (review.booking.status === "SUBMITTED") {
        await authenticatedRequest(`/reviews/${review.booking.id}/action`, {
          method: "POST",
          body: JSON.stringify({
            action: "start_review",
          }),
        });
      }

      await authenticatedRequest(`/reviews/${review.booking.id}/action`, {
        method: "POST",
        body: JSON.stringify({
          action: "reject",
          reason,
        }),
      });

      setBookingDecision("rejected");
      setShowRejectForm(false);
      setRejectionReason("");
      refreshReview();
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : t("bookingReview.errors.rejectBooking"),
      );
    } finally {
      setIsSaving(false);
    }
  }

  const isCompleted =
    review.booking.status === "APPROVED" ||
    review.booking.status === "REJECTED";

  const effectiveDecision: BookingDecision =
    review.booking.status === "APPROVED"
      ? "approved"
      : review.booking.status === "REJECTED"
        ? "rejected"
        : bookingDecision;
  const readinessTitle =
    effectiveDecision === "approved"
      ? t("bookingReview.readiness.approvedTitle")
      : effectiveDecision === "rejected"
        ? t("bookingReview.readiness.rejectedTitle")
        : allDocumentsAccepted
          ? t("bookingReview.readiness.readyTitle")
          : hasCorrectionRequests
            ? t("bookingReview.readiness.waitingTitle")
            : t("bookingReview.readiness.progressTitle");

  const readinessMessage = effectiveDecision
    ? t("bookingReview.readiness.completedMessage")
    : allDocumentsAccepted
      ? t("bookingReview.readiness.readyMessage")
      : hasCorrectionRequests
        ? t("bookingReview.readiness.waitingMessage")
        : t("bookingReview.readiness.progressMessage");

  return (
    <section className="booking-review">
      <header className="booking-review-heading">
        <button
          type="button"
          className="booking-review-back"
          onClick={() => navigate("/reception/reviews")}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          {t("bookingReview.back")}
        </button>

        <div className="booking-review-heading-identity">
          <h1>{patientName}</h1>
          <p>
            <strong>{bookingReference}</strong>
            <span>{formatDateTime(review.booking.createdAt, locale, timeNotAssigned)}</span>
          </p>
        </div>

        <nav className="booking-review-navigation" aria-label={t("bookingReview.navigation.label")}>
          <button
            type="button"
            className="booking-review-skip"
            onClick={() => {
              if (nextReview) {
                navigate(`/reception/reviews/${nextReview.id}`);
              } else {
                navigate("/reception/reviews");
              }
            }}
          >
            {t("bookingReview.navigation.skip")}
          </button>

          <button
            type="button"
            disabled={!previousReview}
            onClick={() => {
              if (previousReview) {
                navigate(`/reception/reviews/${previousReview.id}`);
              }
            }}
          >
            <ChevronLeft size={16} aria-hidden="true" />
            {t("bookingReview.navigation.previous")}
          </button>

          <button
            type="button"
            className="booking-review-next"
            disabled={!nextReview}
            onClick={() => {
              if (nextReview) {
                navigate(`/reception/reviews/${nextReview.id}`);
              }
            }}
          >
            {t("bookingReview.navigation.next")}
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </nav>
      </header>

      <section className="booking-review-final-actions">
        <div className="booking-review-readiness">
          <strong>{readinessTitle}</strong>
          <p>{readinessMessage}</p>
        </div>

        <div className="booking-review-decision-buttons">
          <button
            type="button"
            className="booking-review-message-patient"
            onClick={() => navigate("/reception/messages")}
          >
            {t("bookingReview.actions.messagePatient")}
          </button>
          <button
            type="button"
            className="booking-review-reject"
            onClick={() => setShowRejectForm(true)}
            disabled={isSaving || isCompleted || bookingDecision !== null}
          >
            {t("bookingReview.actions.reject")}
          </button>
          <button
            type="button"
            className="booking-review-approve"
            onClick={approveBooking}
            disabled={
              isSaving ||
              isCompleted ||
              !allDocumentsAccepted ||
              bookingDecision !== null
            }
          >
            {isSaving ? t("bookingReview.actions.approving") : t("bookingReview.actions.approve")}
          </button>
        </div>

        {actionError && (
          <p className="booking-review-action-error" role="alert">
            {actionError}
          </p>
        )}

        {showRejectForm && !isCompleted && bookingDecision === null && (
          <form className="booking-rejection-form" onSubmit={rejectBooking}>
            <label htmlFor="booking-rejection-reason">
              {t("bookingReview.rejection.label")}
            </label>
            <textarea
              id="booking-rejection-reason"
              value={rejectionReason}
              onChange={(event) => setRejectionReason(event.target.value)}
              placeholder={t("bookingReview.rejection.placeholder")}
              minLength={3}
              required
            />
            <div>
              <button
                type="button"
                onClick={() => {
                  setShowRejectForm(false);
                  setRejectionReason("");
                }}
              >
                {t("bookingReview.actions.cancel")}
              </button>
              <button
                type="submit"
                disabled={isSaving || rejectionReason.trim().length < 3}
              >
                {isSaving ? t("bookingReview.actions.rejecting") : t("bookingReview.actions.confirmRejection")}
              </button>
            </div>
          </form>
        )}
      </section>

      <div className="booking-review-workspace">
        <aside className="booking-review-context-rail">
          <div className="booking-review-patient">
            <span className="booking-review-avatar">
              {getInitials(patientName)}
            </span>
            <div>
              <strong>{patientName}</strong>
              <span>{bookingReference}</span>
            </div>
          </div>

          <div className="booking-review-divider" />

          <section className="booking-visit-context">
            <h2>{t("bookingReview.context.title")}</h2>
            <strong>{review.resource.name}</strong>
            <span>{t(`bookingReview.visitType.${review.booking.type.toLowerCase()}`, { defaultValue: review.booking.type })}</span>
            <b>{t("bookingReview.context.requested", { date: formatDateTime(review.slot?.startAt ?? null, locale, timeNotAssigned) })}</b>
            <span>{t("bookingReview.context.clinic")}</span>
            <em>{t(`bookingReview.bookingStatus.${review.booking.status}`, { defaultValue: review.booking.status })}</em>
          </section>

          <div className="booking-review-divider" />

          <section className="booking-required-documents">
            <h2>{t("bookingReview.documents.title")}</h2>

            <div className="booking-document-list">
              {requiredDocuments.map((document) => {
                const isSelected = selectedDocumentId === document.id;
                const status =
                  documentReviews[document.id]?.status ?? "pending";

                return (
                  <button
                    key={document.id}
                    type="button"
                    className={
                      isSelected
                        ? "booking-document-row selected"
                        : "booking-document-row"
                    }
                    aria-pressed={isSelected}
                    onClick={() => {
                      setSelectedDocumentId(document.id);
                      setShowCorrectionForm(false);
                      setCorrectionReason("");
                    }}
                  >
                    <strong>{document.name}</strong>
                    <small>{document.fileName}</small>
                    <em className={`booking-document-status ${status}`}>
                      {t(documentStatusKey(status))}
                    </em>
                  </button>
                );
              })}
            </div>

            <p className="booking-document-count">
              {t("bookingReview.documents.checked", { checked: reviewedCount, total: requiredDocuments.length })}
            </p>
          </section>
        </aside>

        <section className="booking-document-viewer">
          <header className="booking-document-toolbar">
            <div className="booking-document-toolbar-main">
              <strong>
                {selectedDocument?.fileName ?? t("bookingReview.documents.noneSelected")}
              </strong>
              <span>
                {selectedDocument
                  ? t(getFileTypeKey(selectedDocument.mimeType))
                  : t("bookingReview.fileType.file")}
              </span>
              <a
                href={previewUrl ?? undefined}
                target="_blank"
                rel="noreferrer"
                aria-disabled={!previewUrl}
                className={!previewUrl ? "disabled" : undefined}
              >
                <Expand size={16} aria-hidden="true" />
                {t("bookingReview.viewer.expand")}
              </a>

              <a
                href={previewUrl ?? undefined}
                download={selectedDocument?.fileName}
                aria-disabled={!previewUrl}
                className={!previewUrl ? "disabled" : undefined}
              >
                <Download size={16} aria-hidden="true" />
                {t("bookingReview.viewer.download")}
              </a>
            </div>

            <div className="booking-document-toolbar-controls">
              <button
                type="button"
                aria-label={t("bookingReview.viewer.zoomOut")}
                disabled={
                  !isPdfDocument || effectivePdfScale <= MIN_PDF_SCALE
                }
                onClick={() => {
                  setPdfScale(
                    Math.max(
                      MIN_PDF_SCALE,
                      effectivePdfScale - PDF_SCALE_STEP,
                    ),
                  );
                  setPdfFitMode("manual");
                }}
              >
                −
              </button>
              <button
                type="button"
                aria-label={t("bookingReview.viewer.zoomIn")}
                disabled={
                  !isPdfDocument || effectivePdfScale >= MAX_PDF_SCALE
                }
                onClick={() => {
                  setPdfScale(
                    Math.min(
                      MAX_PDF_SCALE,
                      effectivePdfScale + PDF_SCALE_STEP,
                    ),
                  );
                  setPdfFitMode("manual");
                }}
              >
                +
              </button>
              <button
                type="button"
                aria-pressed={pdfFitMode === "width"}
                disabled={!isPdfDocument || naturalPageWidth === 0}
                onClick={() => setPdfFitMode("width")}
              >
                {t("bookingReview.viewer.fitWidth")}
              </button>
              <button
                type="button"
                aria-pressed={pdfFitMode === "page"}
                disabled={
                  !isPdfDocument ||
                  naturalPageWidth === 0 ||
                  naturalPageHeight === 0
                }
                onClick={() => setPdfFitMode("page")}
              >
                {t("bookingReview.viewer.fitPage")}
              </button>
              <button
                type="button"
                aria-label={t("bookingReview.viewer.previousPage")}
                disabled={
                  selectedDocument?.mimeType !== "application/pdf" ||
                  pageCount === 0 ||
                  pageNumber <= 1
                }
                onClick={() => {
                  setPageNumber((currentPage) => Math.max(1, currentPage - 1));
                }}
              >
                <ChevronLeft size={16} aria-hidden="true" />
              </button>
              <span aria-live="polite">
                {pageCount > 0 ? `${pageNumber} / ${pageCount}` : "— / —"}
              </span>
              <button
                type="button"
                aria-label={t("bookingReview.viewer.nextPage")}
                disabled={
                  selectedDocument?.mimeType !== "application/pdf" ||
                  pageCount === 0 ||
                  pageNumber >= pageCount
                }
                onClick={() => {
                  setPageNumber((currentPage) =>
                    Math.min(pageCount, currentPage + 1),
                  );
                }}
              >
                <ChevronRight size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={selectedDocument?.mimeType !== "application/pdf"}
                onClick={() => {
                  setPdfRotation(
                    (currentRotation) => (currentRotation + 90) % 360,
                  );
                }}
              >
                <RotateCw size={16} aria-hidden="true" />
                {t("bookingReview.viewer.rotate")}
              </button>
            </div>
          </header>

          <div
            ref={previewStageRef}
            className="booking-document-preview-stage"
          >
            {isPreviewLoading ? (
              <div className="booking-document-preview-message">
                {t("bookingReview.viewer.loadingPreview")}
              </div>
            ) : previewError ? (
              <div
                className="booking-document-preview-message error"
                role="alert"
              >
                {previewError}
              </div>
            ) : !selectedDocument ? (
              <div className="booking-document-preview-message">
                {t("bookingReview.viewer.noDocument")}
              </div>
            ) : !previewUrl ? (
              <div className="booking-document-preview-message">
                {t("bookingReview.viewer.unavailable")}
              </div>
            ) : selectedDocument.mimeType === "application/pdf" ? (
              <Document
                file={previewUrl}
                onLoadSuccess={({ numPages }) => {
                  setPageCount(numPages);
                  setPageNumber((currentPage) =>
                    Math.min(Math.max(currentPage, 1), numPages),
                  );
                }}
                loading={
                  <div className="booking-document-preview-message">
                    {t("bookingReview.viewer.loadingPdf")}
                  </div>
                }
                error={
                  <div className="booking-document-preview-message error">
                    {t("bookingReview.viewer.pdfError")}
                  </div>
                }
              >
                <Page
                  pageNumber={pageNumber}
                  scale={effectivePdfScale}
                  rotate={pdfRotation}
                  onLoadSuccess={(page) => {
                    const viewport = page.getViewport({ scale: 1 });

                    setPdfPageSize({
                      width: viewport.width,
                      height: viewport.height,
                    });
                  }}
                  className="booking-document-pdf-page"
                />
              </Document>
            ) : selectedDocument.mimeType.startsWith("image/") ? (
              <img
                className="booking-document-preview-image"
                src={previewUrl}
                alt={t("bookingReview.viewer.previewAlt", { name: selectedDocument.name })}
              />
            ) : (
              <div className="booking-document-preview-message">
                <FileText size={32} aria-hidden="true" />

                <strong>{t("bookingReview.viewer.unsupported")}</strong>

                <a href={previewUrl} target="_blank" rel="noreferrer">
                  {t("bookingReview.viewer.openDocument")}
                </a>
              </div>
            )}
          </div>

          <footer className="booking-document-review-actions">
            <div>
              <strong>{selectedDocument?.name ?? t("bookingReview.documents.noDocument")}</strong>
              <span>{t(documentStatusKey(selectedDocumentStatus))}</span>
            </div>
            <button
              type="button"
              className="booking-document-accept"
              onClick={acceptSelectedDocument}
              disabled={
                isSaving ||
                isCompleted ||
                !selectedDocument ||
                selectedDocumentStatus === "accepted"
              }
            >
              <CheckCircle2 size={16} aria-hidden="true" />
              {isSaving
                ? t("bookingReview.actions.saving")
                : selectedDocumentStatus === "accepted"
                  ? t("bookingReview.documentStatus.accepted")
                  : t("bookingReview.actions.markAccepted")}
            </button>
            <button
              type="button"
              className="booking-document-correction"
              onClick={() => setShowCorrectionForm(true)}
              disabled={
                isSaving ||
                isCompleted ||
                !selectedDocument ||
                selectedDocumentStatus === "correction"
              }
            >
              <MessageSquareWarning size={16} aria-hidden="true" />
              {selectedDocumentStatus === "correction"
                ? t("bookingReview.documentStatus.correction")
                : t("bookingReview.actions.requestCorrection")}
            </button>
          </footer>

          {showCorrectionForm && (
            <form
              className="booking-correction-form"
              onSubmit={submitCorrectionRequest}
            >
              <label htmlFor="correction-reason">
                {t("bookingReview.correction.label")}
              </label>
              <textarea
                id="correction-reason"
                value={correctionReason}
                onChange={(event) => setCorrectionReason(event.target.value)}
                placeholder={t("bookingReview.correction.placeholder")}
                minLength={3}
                required
              />
              <div>
                <button
                  type="button"
                  onClick={() => {
                    setShowCorrectionForm(false);
                    setCorrectionReason("");
                  }}
                >
                  {t("bookingReview.actions.cancel")}
                </button>
                <button
                  type="submit"
                  disabled={isSaving || correctionReason.trim().length < 3}
                >
                  {isSaving ? t("bookingReview.actions.sending") : t("bookingReview.actions.sendRequest")}
                </button>
              </div>
            </form>
          )}
        </section>
      </div>

      <footer className="booking-review-progress-footer">
        <span>
          {t("bookingReview.documents.checked", { checked: reviewedCount, total: requiredDocuments.length })}
        </span>
        <span
          className={`booking-review-connection ${
            isSocketConnected ? "connected" : "disconnected"
          }`}
          role="status"
          aria-live="polite"
        >
          {isSocketConnected ? t("bookingReview.connection.connected") : t("bookingReview.connection.reconnecting")}
        </span>
      </footer>
    </section>
  );
}
