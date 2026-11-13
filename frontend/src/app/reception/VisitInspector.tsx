import { useEffect, useState } from "react";
import { FileText, MessageSquare, X } from "lucide-react";
import { Link } from "react-router";

import type {
  ReceptionVisit,
  ReceptionVisitDetails,
} from "./visits-types";

interface VisitInspectorProps {
  visit: ReceptionVisit;
  loadDetails: (bookingId: string) => Promise<ReceptionVisitDetails>;
  onOpenPatient: (patientId: string) => void;
  onClose: () => void;
}

function formatDateTime(value: string | null) {
  if (!value) return "Not scheduled";

  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Africa/Casablanca",
  }).format(new Date(value));
}

function humanize(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((word) => word[0]?.toUpperCase() + word.slice(1))
    .join(" ");
}

export function VisitInspector({
  visit,
  loadDetails,
  onOpenPatient,
  onClose,
}: VisitInspectorProps) {
  const [details, setDetails] = useState<ReceptionVisitDetails | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setDetails(null);
    setErrorMessage(null);

    loadDetails(visit.id)
      .then((response) => {
        if (!cancelled) setDetails(response);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setErrorMessage(
            error instanceof Error ? error.message : "Unable to load appointment",
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [loadDetails, reloadKey, visit.id]);

  return (
    <>
      <button
        type="button"
        className="visits-inspector-scrim"
        aria-label="Close appointment details"
        onClick={onClose}
      />
      <aside
        className="visits-inspector"
        role="dialog"
        aria-modal="true"
        aria-labelledby="visit-inspector-title"
      >
        <header className="visits-inspector-header">
          <div>
            <span>BOOKING RECORD</span>
            <h2 id="visit-inspector-title">Appointment details</h2>
          </div>
          <button type="button" aria-label="Close appointment details" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </header>

        <div className="visits-inspector-body">
          {errorMessage ? (
            <div className="visits-inspector-state" role="alert">
              <strong>Appointment could not be loaded</strong>
              <span>{errorMessage}</span>
              <button type="button" onClick={() => setReloadKey((key) => key + 1)}>
                Try again
              </button>
            </div>
          ) : !details ? (
            <div className="visits-inspector-state" aria-live="polite">
              Loading appointment details…
            </div>
          ) : (
            <>
              <section className="visits-inspector-identity">
                <h3>{details.patient?.fullName ?? visit.patientName ?? "Patient"}</h3>
                <strong>{visit.id.slice(0, 8).toUpperCase()}</strong>
                <span>{humanize(details.booking.status)}</span>
              </section>

              <button
                type="button"
                className="visits-inspector-link"
                onClick={() => onOpenPatient(details.booking.patientId)}
              >
                Open selected patient profile
              </button>

              <section className="visits-inspector-section">
                <h3>Visit information</h3>
                <dl>
                  <div><dt>Resource</dt><dd>{details.resource.name}</dd></div>
                  <div><dt>Visit type</dt><dd>{humanize(details.booking.type)}</dd></div>
                  <div><dt>Scheduled visit · clinic local time</dt><dd>{formatDateTime(details.slot?.startAt ?? null)}</dd></div>
                </dl>
                <small>Maârif Medical</small>
              </section>

              <section className="visits-inspector-section">
                <h3>Arrival and queue</h3>
                <dl>
                  <div><dt>Arrival state</dt><dd>{details.booking.status === "APPROVED" ? "Not checked in" : humanize(details.booking.status)}</dd></div>
                  <div><dt>Check-in time</dt><dd>{["IN_QUEUE", "IN_PROGRESS", "DONE"].includes(details.booking.status) ? "Recorded" : "—"}</dd></div>
                </dl>
                {["IN_QUEUE", "IN_PROGRESS"].includes(details.booking.status) && (
                  <Link className="visits-inspector-link" to="/reception/queue">View linked queue</Link>
                )}
              </section>

              <section className="visits-inspector-section">
                <h3>Required documents</h3>
                {details.documents.length === 0 ? (
                  <p>No documents are attached to this booking.</p>
                ) : (
                  details.documents.map((document) => (
                    <div className="visits-document" key={document.id}>
                      <FileText size={16} aria-hidden="true" />
                      <div><strong>{humanize(document.docType)}</strong><span>{humanize(document.status)}</span></div>
                    </div>
                  ))
                )}
                {["SUBMITTED", "IN_REVIEW"].includes(details.booking.status) && (
                  <Link className="visits-inspector-link" to={`/reception/reviews/${details.booking.id}`}>Open document review</Link>
                )}
              </section>

              <section className="visits-inspector-section">
                <h3>Booking conversation</h3>
                <p>Replies and follow-ups stay with this booking.</p>
                <Link className="visits-inspector-link" to="/reception/messages">
                  <MessageSquare size={16} aria-hidden="true" />
                  Open conversation
                </Link>
              </section>
            </>
          )}
        </div>
      </aside>
    </>
  );
}
