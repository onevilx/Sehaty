import { IdentityLabel } from "../../components/ui/IdentityAvatar";
import { ShellIcon } from "../../components/layout/ShellIcon";
import { SButton, SButtonLink } from "../../components/ui/SButton";
import {
  receptionText,
  receptionLocale,
  receptionStatus,
  receptionError,
  useReceptionTranslation,
} from "./reception-i18n";
import { useEffect, useState } from "react";
import { FileText, MessageSquare } from "lucide-react";

import type { ReceptionVisit, ReceptionVisitDetails } from "./visits-types";

interface VisitInspectorProps {
  visit: ReceptionVisit;
  loadDetails: (bookingId: string) => Promise<ReceptionVisitDetails>;
  onOpenPatient: (patientId: string) => void;
  onClose: () => void;
}

function formatDateTime(value: string | null, timeZone: string) {
  if (!value) return receptionText("Not scheduled");

  return new Intl.DateTimeFormat(receptionLocale(), {
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone,
  }).format(new Date(value));
}

function humanize(value: string) {
  return receptionStatus(value);
}

export function VisitInspector({
  visit,
  loadDetails,
  onOpenPatient,
  onClose,
}: VisitInspectorProps) {
  const { timeZone, clinicName } = useReceptionTranslation();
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
            error instanceof Error
              ? error.message
              : receptionText("Unable to load appointment"),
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
        aria-label={receptionText("Close appointment details")}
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
            <span>{receptionText("BOOKING RECORD")}</span>
            <h2 id="visit-inspector-title">
              {receptionText("Appointment details")}
            </h2>
          </div>
          <button
            className="shell-icon-button"
            type="button"
            aria-label={receptionText("Close appointment details")}
            onClick={onClose}
          >
            <ShellIcon name="close" />
          </button>
        </header>

        <div className="visits-inspector-body">
          {errorMessage ? (
            <div className="visits-inspector-state" role="alert">
              <strong>
                {receptionText("Appointment could not be loaded")}
              </strong>
              <span>{receptionError(errorMessage)}</span>
              <SButton
                variant="secondary"
                type="button"
                onClick={() => setReloadKey((key) => key + 1)}
              >
                {receptionText("Try again")}
              </SButton>
            </div>
          ) : !details ? (
            <div className="visits-inspector-state" aria-live="polite">
              {receptionText("Loading appointment details…")}
            </div>
          ) : (
            <>
              <section className="visits-inspector-identity">
                <h3>
                  <IdentityLabel
                    name={details.patient?.fullName ?? visit.patientName}
                    src={details.patient?.avatarUrl ?? visit.patientAvatarUrl}
                    size={28}
                  >
                    {details.patient?.fullName ??
                      visit.patientName ??
                      receptionText("Patient")}
                  </IdentityLabel>
                </h3>
                <strong>{visit.id.slice(0, 8).toUpperCase()}</strong>
                <span>{humanize(details.booking.status)}</span>
              </section>

              <button
                type="button"
                className="visits-inspector-link"
                onClick={() => onOpenPatient(details.booking.patientId)}
              >
                {receptionText("Open selected patient profile")}
              </button>

              <section className="visits-inspector-section">
                <h3>{receptionText("Visit information")}</h3>
                <dl>
                  <div>
                    <dt>{receptionText("Resource")}</dt>
                    <dd>
                      <IdentityLabel
                        name={details.resource.name}
                        src={details.resource.avatarUrl}
                        type={details.resource.type}
                        size={24}
                      />
                    </dd>
                  </div>
                  <div>
                    <dt>{receptionText("Visit type")}</dt>
                    <dd>{humanize(details.booking.type)}</dd>
                  </div>
                  <div>
                    <dt>
                      {receptionText("Scheduled visit · clinic local time")}
                    </dt>
                    <dd>
                      {formatDateTime(details.slot?.startAt ?? null, timeZone)}
                    </dd>
                  </div>
                </dl>
                <small>{clinicName}</small>
              </section>

              <section className="visits-inspector-section">
                <h3>{receptionText("Arrival and queue")}</h3>
                <dl>
                  <div>
                    <dt>{receptionText("Arrival state")}</dt>
                    <dd>
                      {details.booking.status === "APPROVED"
                        ? receptionText("Not checked in")
                        : humanize(details.booking.status)}
                    </dd>
                  </div>
                  <div>
                    <dt>{receptionText("Check-in time")}</dt>
                    <dd>
                      {["IN_QUEUE", "IN_PROGRESS", "DONE"].includes(
                        details.booking.status,
                      )
                        ? receptionText("Recorded")
                        : "—"}
                    </dd>
                  </div>
                </dl>
                {["IN_QUEUE", "IN_PROGRESS"].includes(
                  details.booking.status,
                ) && (
                  <SButtonLink
                    variant="secondary"
                    block
                    className="visits-inspector-link"
                    to="/reception/queue"
                  >
                    {receptionText("View linked queue")}
                  </SButtonLink>
                )}
              </section>

              <section className="visits-inspector-section">
                <h3>{receptionText("Required documents")}</h3>
                {details.documents.length === 0 ? (
                  <p>
                    {receptionText(
                      "No documents are attached to this booking.",
                    )}
                  </p>
                ) : (
                  details.documents.map((document) => (
                    <div className="visits-document" key={document.id}>
                      <FileText size={16} aria-hidden="true" />
                      <div>
                        <strong>{humanize(document.docType)}</strong>
                        <span>{humanize(document.status)}</span>
                      </div>
                    </div>
                  ))
                )}
                {["SUBMITTED", "IN_REVIEW"].includes(
                  details.booking.status,
                ) && (
                  <SButtonLink
                    variant="secondary"
                    block
                    className="visits-inspector-link"
                    to={`/reception/reviews/${details.booking.id}`}
                  >
                    {receptionText("Open document review")}
                  </SButtonLink>
                )}
              </section>

              <section className="visits-inspector-section">
                <h3>{receptionText("Booking conversation")}</h3>
                <p>
                  {receptionText(
                    "Replies and follow-ups stay with this booking.",
                  )}
                </p>
                <SButtonLink
                  variant="secondary"
                  block
                  className="visits-inspector-link"
                  to="/reception/messages"
                >
                  <MessageSquare size={16} aria-hidden="true" />
                  {receptionText("Open conversation")}
                </SButtonLink>
              </section>
            </>
          )}
        </div>
      </aside>
    </>
  );
}

