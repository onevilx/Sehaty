import { useEffect, useState } from "react";
import { FileText, MessageSquare, X } from "lucide-react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";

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

function formatDateTime(value: string | null, locale: string, fallback: string) {
  if (!value) return fallback;

  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Africa/Casablanca",
  }).format(new Date(value));
}

export function VisitInspector({
  visit,
  loadDetails,
  onOpenPatient,
  onClose,
}: VisitInspectorProps) {
  const { t, i18n } = useTranslation("reception");
  const locale = i18n.resolvedLanguage === "ar" ? "ar-MA" : "en-GB";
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
            error instanceof Error ? error.message : t("visits.visitInspector.loadError"),
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [loadDetails, reloadKey, t, visit.id]);

  return (
    <>
      <button
        type="button"
        className="visits-inspector-scrim"
        aria-label={t("visits.visitInspector.close")}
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
            <span>{t("visits.visitInspector.eyebrow")}</span>
            <h2 id="visit-inspector-title">{t("visits.visitInspector.title")}</h2>
          </div>
          <button type="button" aria-label={t("visits.visitInspector.close")} onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </header>

        <div className="visits-inspector-body">
          {errorMessage ? (
            <div className="visits-inspector-state" role="alert">
              <strong>{t("visits.states.appointmentDetailsError")}</strong>
              <span>{errorMessage}</span>
              <button type="button" onClick={() => setReloadKey((key) => key + 1)}>
                {t("visits.actions.tryAgain")}
              </button>
            </div>
          ) : !details ? (
            <div className="visits-inspector-state" aria-live="polite">
              {t("visits.states.loadingAppointmentDetails")}
            </div>
          ) : (
            <>
              <section className="visits-inspector-identity">
                <h3>{details.patient?.fullName ?? visit.patientName ?? t("visits.fallback.patient")}</h3>
                <strong>{visit.id.slice(0, 8).toUpperCase()}</strong>
                <span>{t(`visits.status.${details.booking.status}`)}</span>
              </section>

              <button
                type="button"
                className="visits-inspector-link"
                onClick={() => onOpenPatient(details.booking.patientId)}
              >
                {t("visits.visitInspector.openPatient")}
              </button>

              <section className="visits-inspector-section">
                <h3>{t("visits.visitInspector.visitInformation")}</h3>
                <dl>
                  <div><dt>{t("visits.columns.resource")}</dt><dd>{details.resource.name}</dd></div>
                  <div><dt>{t("visits.columns.visitType")}</dt><dd>{t(`visits.visitType.${details.booking.type.toLowerCase()}`, { defaultValue: details.booking.type })}</dd></div>
                  <div><dt>{t("visits.visitInspector.scheduledVisit")}</dt><dd>{formatDateTime(details.slot?.startAt ?? null, locale, t("visits.fallback.notScheduled"))}</dd></div>
                </dl>
                <small>{t("visits.clinicName")}</small>
              </section>

              <section className="visits-inspector-section">
                <h3>{t("visits.visitInspector.arrivalQueue")}</h3>
                <dl>
                  <div><dt>{t("visits.visitInspector.arrivalState")}</dt><dd>{details.booking.status === "APPROVED" ? t("visits.arrival.notCheckedIn") : t(`visits.status.${details.booking.status}`)}</dd></div>
                  <div><dt>{t("visits.visitInspector.checkInTime")}</dt><dd>{["IN_QUEUE", "IN_PROGRESS", "DONE"].includes(details.booking.status) ? t("visits.visitInspector.recorded") : "—"}</dd></div>
                </dl>
                {["IN_QUEUE", "IN_PROGRESS"].includes(details.booking.status) && (
                  <Link className="visits-inspector-link" to="/reception/queue">{t("visits.visitInspector.viewQueue")}</Link>
                )}
              </section>

              <section className="visits-inspector-section">
                <h3>{t("visits.visitInspector.requiredDocuments")}</h3>
                {details.documents.length === 0 ? (
                  <p>{t("visits.visitInspector.noDocuments")}</p>
                ) : (
                  details.documents.map((document) => (
                    <div className="visits-document" key={document.id}>
                      <FileText size={16} aria-hidden="true" />
                      <div><strong>{t(`visits.documentType.${document.docType}`, { defaultValue: document.docType.replaceAll("_", " ") })}</strong><span>{t(`visits.documentStatus.${document.status}`, { defaultValue: document.status.replaceAll("_", " ") })}</span></div>
                    </div>
                  ))
                )}
                {["SUBMITTED", "IN_REVIEW"].includes(details.booking.status) && (
                  <Link className="visits-inspector-link" to={`/reception/reviews/${details.booking.id}`}>{t("visits.visitInspector.openDocumentReview")}</Link>
                )}
              </section>

              <section className="visits-inspector-section">
                <h3>{t("visits.visitInspector.conversation")}</h3>
                <p>{t("visits.visitInspector.conversationHelp")}</p>
                <Link className="visits-inspector-link" to="/reception/messages">
                  <MessageSquare size={16} aria-hidden="true" />
                  {t("visits.visitInspector.openConversation")}
                </Link>
              </section>
            </>
          )}
        </div>
      </aside>
    </>
  );
}
