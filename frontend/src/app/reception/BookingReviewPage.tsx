import {
  ArrowLeft,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  FileText,
} from "lucide-react";
import { useNavigate, useParams } from "react-router";
import { useState } from "react";
import { REVIEW_REQUESTS } from "./review-data";

const REVIEW_DOCUMENTS = [
  {
    id: "identity",
    name: "Identity document",
    fileName: "identity-demo.pdf",
    status: "Pending review",
  },
  {
    id: "referral",
    name: "Medical referral",
    fileName: "referral-demo.pdf",
    status: "Pending review",
  },
];

export default function BookingReviewPage() {
  const navigate = useNavigate();
  const { bookingId } = useParams<{ bookingId: string }>();
  const request = REVIEW_REQUESTS.find((item) => item.id === bookingId);
  const [selectedDocumentId, setSelectedDocumentId] = useState(
    REVIEW_DOCUMENTS[0].id,
  );

  if (!request) {
    return (
      <section className="booking-review">
        <button
          type="button"
          className="booking-review-back"
          onClick={() => navigate("/reception/reviews")}
        >
          <ArrowLeft size={18} aria-hidden="true" />
          Back to Review Inbox
        </button>

        <p>Booking review not found.</p>
      </section>
    );
  }
  const requiredDocuments = REVIEW_DOCUMENTS.slice(0, request.totalDocuments);
  const currentIndex = REVIEW_REQUESTS.findIndex(
    (item) => item.id === request.id,
  );

  const previousRequest = REVIEW_REQUESTS[currentIndex - 1];
  const nextRequest = REVIEW_REQUESTS[currentIndex + 1];

  function openReview(requestId: string | undefined) {
    if (requestId) {
      navigate(`/reception/reviews/${requestId}`);
    }
  }
  return (
    <section className="booking-review">
      <button
        type="button"
        className="booking-review-back"
        onClick={() => navigate("/reception/reviews")}
      >
        <ArrowLeft size={18} aria-hidden="true" />
        Back to Review Inbox
      </button>

      <header className="booking-review-heading">
        <div className="booking-review-identity">
          <span className="booking-review-avatar">{request.initials}</span>

          <div>
            <h1>{request.patientName}</h1>
            <p>
              {request.reference} · {request.submittedAgo}
            </p>
          </div>
        </div>

        <div className="booking-review-navigation">
          <button
            type="button"
            className="booking-review-skip"
            onClick={() => navigate("/reception/reviews")}
          >
            Skip for now
          </button>

          <button
            type="button"
            disabled={!previousRequest}
            onClick={() => openReview(previousRequest?.id)}
          >
            <ChevronLeft size={16} aria-hidden="true" />
            Previous
          </button>

          <button
            type="button"
            disabled={!nextRequest}
            onClick={() => openReview(nextRequest?.id)}
          >
            Next
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="booking-review-progress">
        <span className="booking-review-progress-marker" aria-hidden="true" />

        <div>
          <strong>Review in progress</strong>
          <p>Check each required document before approval.</p>
        </div>
      </div>

      <div className="booking-review-workspace">
        <aside className="booking-visit-context">
          <h2>Visit context</h2>

          <dl>
            <div>
              <dt>Patient</dt>
              <dd>{request.patientName}</dd>
            </div>

            <div>
              <dt>Resource</dt>
              <dd>{request.resourceName}</dd>
            </div>

            <div>
              <dt>Booking type</dt>
              <dd>Consultation</dd>
            </div>

            <div>
              <dt>Requested time</dt>
              <dd>
                <CalendarClock size={16} aria-hidden="true" />
                {request.appointmentTime}
              </dd>
            </div>

            <div>
              <dt>Status</dt>
              <dd>{request.status}</dd>
            </div>
          </dl>
        </aside>

        <section className="booking-required-documents">
          <header>
            <div>
              <h2>Required documents</h2>
              <p>Select a document to review it.</p>
            </div>

            <strong>
              {request.checkedDocuments} of {request.totalDocuments} checked
            </strong>
          </header>

          <div className="booking-document-list">
            {requiredDocuments.map((document) => {
              const isSelected = selectedDocumentId === document.id;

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
                  onClick={() => setSelectedDocumentId(document.id)}
                >
                  <FileText size={20} aria-hidden="true" />

                  <span>
                    <strong>{document.name}</strong>
                    <small>{document.fileName}</small>
                  </span>

                  <em>{document.status}</em>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </section>
  );
}
