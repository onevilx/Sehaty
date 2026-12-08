import {
  IdentityAvatar,
  IdentityLabel,
} from "../../components/ui/IdentityAvatar";
import { SButton } from "../../components/ui/SButton";
import {
  receptionText,
  receptionLocale,
  receptionStatus,
  receptionError,
  useReceptionTranslation,
} from "./reception-i18n";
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
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { useAuth } from "../../auth/AuthContext";
import { useSocket } from "../../hooks/useSocket";
import { useReceptionReviews } from "./useReceptionReviews";

import { useBookingReview } from "./useBookingReview";
import type { BookingUpdatedPayload } from "./realtime-types";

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

function formatDateTime(value: string | null, timeZone: string) {
  if (!value) return receptionText("Time not assigned");

  return new Intl.DateTimeFormat(receptionLocale(), {
    timeZone,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatStatus(status: string) {
  return receptionStatus(status);
}

function formatDocumentName(docType: string) {
  if (docType === "ID") return receptionText("Identity document");
  if (docType === "REFERRAL") return receptionText("Medical referral");

  return formatStatus(docType);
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

function documentStatusLabel(status: DocumentReviewStatus) {
  if (status === "accepted") return receptionText("Accepted");
  if (status === "correction") return receptionText("Correction requested");
  return receptionText("Pending review");
}
function getFileTypeLabel(mimeType: string) {
  if (mimeType === "application/pdf") return "PDF";
  if (mimeType.startsWith("image/")) return receptionText("Image");

  if (
    mimeType ===
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    return "DOCX";
  }

  return receptionText("File");
}

const MIN_PDF_SCALE = 0.6;
const MAX_PDF_SCALE = 2;
const PDF_SCALE_STEP = 0.2;

export default function BookingReviewPage() {
  const { timeZone, clinicName } = useReceptionTranslation();
  const { hasPermission } = useAuth();
  const canUpdateReview = hasPermission("update", "review");
  const canCreateChat = hasPermission("create", "chat");
  const navigate = useNavigate();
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
    const handleConnect = () => {
      setIsSocketConnected(true);
      refreshReview();
    };
    const handleDisconnect = () => setIsSocketConnected(false);
    const handleBookingUpdated = (payload: BookingUpdatedPayload) => {
      if (payload.bookingId === bookingId) refreshReview();
    };

    setIsSocketConnected(socket.connected);
    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("booking.updated", handleBookingUpdated);

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("booking.updated", handleBookingUpdated);
    };
  }, [bookingId, refreshReview, socket]);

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
              : receptionText("Unable to load this document preview"),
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
  }, [authenticatedRequest, review, selectedDocumentForPreview]);
  if (isLoading) {
    return (
      <section className="booking-review booking-review-message">
        <p>{receptionText("Loading booking review...")}</p>
      </section>
    );
  }

  if (errorMessage || !review) {
    return (
      <section className="booking-review booking-review-message">
        <SButton
          variant="ghost"
          type="button"
          className="booking-review-back"
          style={{ paddingInline: 0, justifyContent: "flex-start" }}
          onClick={() => navigate("/reception/reviews")}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          {receptionText("Review Inbox")}
        </SButton>
        <p>
          {receptionError(errorMessage) ||
            receptionText("Booking review not found.")}
        </p>
      </section>
    );
  }

  const patientName =
    review.patient?.fullName ?? receptionText("Unknown patient");
  const bookingReference = review.booking.id.slice(0, 8).toUpperCase();
  const requiredDocuments = review.documents.map((document) => ({
    ...document,
    name: formatDocumentName(document.docType),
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
  const isPdfDocument = selectedDocument?.mimeType === "application/pdf";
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
    if (!canUpdateReview || !selectedDocument || isSaving) return;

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
          : receptionText("Unable to accept this document"),
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function submitCorrectionRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const reason = correctionReason.trim();

    if (
      !canUpdateReview ||
      !selectedDocument ||
      reason.length < 3 ||
      isSaving
    ) {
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
          : receptionText("Unable to request a document correction"),
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function approveBooking() {
    if (!canUpdateReview || !allDocumentsAccepted || isSaving) return;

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
          : receptionText("Unable to approve this booking"),
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function rejectBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const reason = rejectionReason.trim();

    if (!canUpdateReview || reason.length < 3 || isSaving) return;

    setIsSaving(true);
    setActionError(null);

    try {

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
          : receptionText("Unable to reject this booking"),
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
      ? receptionText("Booking approved")
      : effectiveDecision === "rejected"
        ? receptionText("Booking rejected")
        : allDocumentsAccepted
          ? receptionText("Ready for decision")
          : hasCorrectionRequests
            ? receptionText("Waiting on patient")
            : receptionText("Review in progress");

  const readinessMessage = effectiveDecision
    ? receptionText(
        "The booking decision has been recorded. This review is now read-only.",
      )
    : allDocumentsAccepted
      ? receptionText("Every required document has been accepted.")
      : hasCorrectionRequests
        ? receptionText("A corrected document is required before approval.")
        : receptionText("Check each required document before approval.");

  return (
    <section className="booking-review">
      <header className="booking-review-heading">
        <SButton
          variant="ghost"
          type="button"
          className="booking-review-back"
          style={{ paddingInline: 0, justifyContent: "flex-start" }}
          onClick={() => navigate("/reception/reviews")}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          {receptionText("Review Inbox")}
        </SButton>

        <div className="booking-review-heading-identity">
          <h1>
            <IdentityLabel
              name={patientName}
              src={review.patient?.avatarUrl}
              size={44}
            />
          </h1>
          <p>
            <strong>{bookingReference}</strong>
            <span>{formatDateTime(review.booking.createdAt, timeZone)}</span>
          </p>
        </div>

        <nav
          className="booking-review-navigation"
          aria-label={receptionText("Review queue")}
        >
          <SButton
            variant="ghost"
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
            {receptionText("Skip for now")}
          </SButton>

          <SButton
            variant="ghost"
            type="button"
            disabled={!previousReview}
            onClick={() => {
              if (previousReview) {
                navigate(`/reception/reviews/${previousReview.id}`);
              }
            }}
          >
            <ChevronLeft size={16} aria-hidden="true" />
            {receptionText("Previous")}
          </SButton>

          <SButton
            variant="primary"
            type="button"
            className="booking-review-next"
            disabled={!nextReview}
            onClick={() => {
              if (nextReview) {
                navigate(`/reception/reviews/${nextReview.id}`);
              }
            }}
          >
            {receptionText("Next")}
            <ChevronRight size={16} aria-hidden="true" />
          </SButton>
        </nav>
      </header>

      <section className="booking-review-final-actions">
        <div className="booking-review-readiness">
          <strong>{readinessTitle}</strong>
          <p>{readinessMessage}</p>
        </div>

        <div className="booking-review-decision-buttons">
          <SButton
            variant="ghost"
            type="button"
            className="booking-review-message-patient"
            disabled={!canCreateChat}
            onClick={() =>
              navigate(
                `/reception/messages?bookingId=${encodeURIComponent(review.booking.id)}`,
              )
            }
          >
            {receptionText("Message patient")}
          </SButton>
          <SButton
            variant="ghost"
            type="button"
            className="booking-review-reject"
            onClick={() => setShowRejectForm(true)}
            disabled={
              !canUpdateReview ||
              isSaving ||
              isCompleted ||
              bookingDecision !== null
            }
          >
            {receptionText("Reject")}
          </SButton>
          <SButton
            variant="primary"
            type="button"
            className="booking-review-approve"
            onClick={approveBooking}
            disabled={
              isSaving ||
              !canUpdateReview ||
              isCompleted ||
              !allDocumentsAccepted ||
              bookingDecision !== null
            }
          >
            {isSaving
              ? receptionText("Approving…")
              : receptionText("Approve booking")}
          </SButton>
        </div>

        {review.booking.status === "REJECTED" && (
          <section
            className="booking-review-rejection-summary"
            aria-label={receptionText("Rejection explanation")}
          >
            <strong>{receptionText("Rejection explanation")}</strong>
            <p dir="auto">
              {review.booking.rejectionReason ||
                receptionText("No rejection explanation was recorded.")}
            </p>
          </section>
        )}

        {actionError && (
          <p className="booking-review-action-error" role="alert">
            {receptionError(actionError)}
          </p>
        )}

        {showRejectForm && !isCompleted && bookingDecision === null && (
          <form className="booking-rejection-form" onSubmit={rejectBooking}>
            <label htmlFor="booking-rejection-reason">
              {receptionText("Reason for rejecting this booking")}
            </label>
            <textarea
              id="booking-rejection-reason"
              value={rejectionReason}
              onChange={(event) => setRejectionReason(event.target.value)}
              placeholder={receptionText(
                "Explain why this booking cannot be approved.",
              )}
              minLength={3}
              required
            />
            <div>
              <SButton
                variant="secondary"
                type="button"
                onClick={() => {
                  setShowRejectForm(false);
                  setRejectionReason("");
                }}
              >
                {receptionText("Cancel")}
              </SButton>
              <SButton
                variant="destructive"
                type="submit"
                disabled={
                  !canUpdateReview ||
                  isSaving ||
                  rejectionReason.trim().length < 3
                }
              >
                {isSaving
                  ? receptionText("Rejecting…")
                  : receptionText("Confirm rejection")}
              </SButton>
            </div>
          </form>
        )}
      </section>

      <div className="booking-review-workspace">
        <aside className="booking-review-context-rail">
          <div className="booking-review-patient">
            <IdentityAvatar
              name={patientName}
              src={review.patient?.avatarUrl}
              size={40}
            />
            <div>
              <strong>{patientName}</strong>
              <span>{bookingReference}</span>
            </div>
          </div>

          <div className="booking-review-divider" />

          <section className="booking-visit-context">
            <h2>{receptionText("Visit context")}</h2>
            <strong>
              <IdentityLabel
                name={review.resource.name}
                src={review.resource.avatarUrl}
                type={review.resource.type}
                size={24}
              />
            </strong>
            <span>{formatStatus(review.booking.type)}</span>
            <b>
              {receptionText("Requested ·")}{" "}
              {formatDateTime(review.slot?.startAt ?? null, timeZone)}
            </b>
            <span>{clinicName}</span>
            <em>{formatStatus(review.booking.status)}</em>
            <div className="booking-visit-reason">
              <span>{receptionText("Appointment reason")}</span>
              <p dir="auto">
                {review.booking.reason ||
                  receptionText("No appointment reason was provided.")}
              </p>
            </div>
          </section>

          <div className="booking-review-divider" />

          <section className="booking-required-documents">
            <h2>{receptionText("Required documents")}</h2>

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
                      {documentStatusLabel(status)}
                    </em>
                  </button>
                );
              })}
            </div>

            <p className="booking-document-count">
              {receptionText("{{checked}} of {{total}} documents checked", {
                checked: reviewedCount,
                total: requiredDocuments.length,
              })}
            </p>
          </section>
        </aside>

        <section className="booking-document-viewer">
          <header className="booking-document-toolbar">
            <div className="booking-document-toolbar-main">
              <strong>
                {selectedDocument?.fileName ??
                  receptionText("No document selected")}
              </strong>
              <span>
                {selectedDocument
                  ? getFileTypeLabel(selectedDocument.mimeType)
                  : receptionText("File")}
              </span>
              <a
                href={previewUrl ?? undefined}
                target="_blank"
                rel="noreferrer"
                aria-disabled={!previewUrl}
                className={!previewUrl ? "disabled" : undefined}
              >
                <Expand size={16} aria-hidden="true" />
                {receptionText("Expand")}
              </a>

              <a
                href={previewUrl ?? undefined}
                download={selectedDocument?.fileName}
                aria-disabled={!previewUrl}
                className={!previewUrl ? "disabled" : undefined}
              >
                <Download size={16} aria-hidden="true" />
                {receptionText("Download")}
              </a>
            </div>

            <div className="booking-document-toolbar-controls">
              <button
                type="button"
                aria-label={receptionText("Zoom out")}
                disabled={!isPdfDocument || effectivePdfScale <= MIN_PDF_SCALE}
                onClick={() => {
                  setPdfScale(
                    Math.max(MIN_PDF_SCALE, effectivePdfScale - PDF_SCALE_STEP),
                  );
                  setPdfFitMode("manual");
                }}
              >
                −
              </button>
              <button
                type="button"
                aria-label={receptionText("Zoom in")}
                disabled={!isPdfDocument || effectivePdfScale >= MAX_PDF_SCALE}
                onClick={() => {
                  setPdfScale(
                    Math.min(MAX_PDF_SCALE, effectivePdfScale + PDF_SCALE_STEP),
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
                {receptionText("Fit width")}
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
                {receptionText("Fit page")}
              </button>
              <button
                type="button"
                aria-label={receptionText("Previous page")}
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
                aria-label={receptionText("Next page")}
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
                {receptionText("Rotate")}
              </button>
            </div>
          </header>

          <div ref={previewStageRef} className="booking-document-preview-stage">
            {isPreviewLoading ? (
              <div className="booking-document-preview-message">
                {receptionText("Loading document preview...")}
              </div>
            ) : previewError ? (
              <div
                className="booking-document-preview-message error"
                role="alert"
              >
                {receptionError(previewError)}
              </div>
            ) : !selectedDocument ? (
              <div className="booking-document-preview-message">
                {receptionText("No document is attached to this booking.")}
              </div>
            ) : !previewUrl ? (
              <div className="booking-document-preview-message">
                {receptionText("Document preview is unavailable.")}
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
                    {receptionText("Loading PDF...")}
                  </div>
                }
                error={
                  <div className="booking-document-preview-message error">
                    {receptionText("Unable to display this PDF.")}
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
                alt={receptionText("{{name}} preview", {
                  name: selectedDocument.name,
                })}
              />
            ) : (
              <div className="booking-document-preview-message">
                <FileText size={32} aria-hidden="true" />

                <strong>
                  {receptionText("Preview is not available for this file type")}
                </strong>

                <a href={previewUrl} target="_blank" rel="noreferrer">
                  {receptionText("Open document")}
                </a>
              </div>
            )}
          </div>

          <footer className="booking-document-review-actions">
            <div>
              <strong>
                {selectedDocument?.name ?? receptionText("No document")}
              </strong>
              <span>{documentStatusLabel(selectedDocumentStatus)}</span>
            </div>
            <SButton
              variant="primary"
              type="button"
              className="booking-document-accept"
              onClick={acceptSelectedDocument}
              disabled={
                isSaving ||
                !canUpdateReview ||
                isCompleted ||
                !selectedDocument ||
                selectedDocumentStatus === "accepted"
              }
            >
              <CheckCircle2 size={16} aria-hidden="true" />
              {isSaving
                ? receptionText("Saving…")
                : selectedDocumentStatus === "accepted"
                  ? receptionText("Accepted")
                  : receptionText("Mark accepted")}
            </SButton>
            <SButton
              variant="ghost"
              type="button"
              className="booking-document-correction"
              onClick={() => setShowCorrectionForm(true)}
              disabled={
                isSaving ||
                !canUpdateReview ||
                isCompleted ||
                !selectedDocument ||
                selectedDocumentStatus === "correction"
              }
            >
              <MessageSquareWarning size={16} aria-hidden="true" />
              {selectedDocumentStatus === "correction"
                ? receptionText("Correction requested")
                : receptionText("Request correction")}
            </SButton>
          </footer>

          {showCorrectionForm && (
            <form
              className="booking-correction-form"
              onSubmit={submitCorrectionRequest}
            >
              <label htmlFor="correction-reason">
                {receptionText("Why does this document need correction?")}
              </label>
              <textarea
                id="correction-reason"
                value={correctionReason}
                onChange={(event) => setCorrectionReason(event.target.value)}
                placeholder={receptionText(
                  "Describe what the patient needs to replace or correct.",
                )}
                minLength={3}
                required
              />
              <div>
                <SButton
                  variant="secondary"
                  type="button"
                  onClick={() => {
                    setShowCorrectionForm(false);
                    setCorrectionReason("");
                  }}
                >
                  {receptionText("Cancel")}
                </SButton>
                <SButton
                  variant="primary"
                  type="submit"
                  disabled={
                    !canUpdateReview ||
                    isSaving ||
                    correctionReason.trim().length < 3
                  }
                >
                  {isSaving
                    ? receptionText("Sending…")
                    : receptionText("Send request")}
                </SButton>
              </div>
            </form>
          )}
        </section>
      </div>

      <footer className="booking-review-progress-footer">
        <span>
          {receptionText("{{checked}} of {{total}} documents checked", {
            checked: reviewedCount,
            total: requiredDocuments.length,
          })}
        </span>
        <span
          className={`booking-review-connection ${
            isSocketConnected ? "connected" : "disconnected"
          }`}
          role="status"
          aria-live="polite"
        >
          {isSocketConnected
            ? receptionText("Connected")
            : receptionText("Reconnecting")}
        </span>
      </footer>
    </section>
  );
}

