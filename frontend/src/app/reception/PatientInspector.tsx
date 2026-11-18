import { CalendarDays, X } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { ReceptionPatient } from "./visits-types";

interface PatientInspectorProps {
  patient: ReceptionPatient;
  onOpenVisit: (bookingId: string) => void;
  onClose: () => void;
}

function formatVisit(value: string | null, locale: string, fallback: string) {
  if (!value) return fallback;
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Africa/Casablanca",
  }).format(new Date(value));
}

export function PatientInspector({
  patient,
  onOpenVisit,
  onClose,
}: PatientInspectorProps) {
  const { t, i18n } = useTranslation("reception");
  const locale = i18n.resolvedLanguage === "ar" ? "ar-MA" : "en-GB";
  const notScheduled = t("visits.fallback.notScheduled");

  return (
    <>
      <button
        type="button"
        className="visits-inspector-scrim"
        aria-label={t("visits.patientInspector.close")}
        onClick={onClose}
      />
      <aside
        className="visits-inspector"
        role="dialog"
        aria-modal="true"
        aria-labelledby="patient-inspector-title"
      >
        <header className="visits-inspector-header">
          <div>
            <span>{t("visits.patientInspector.eyebrow")}</span>
            <h2 id="patient-inspector-title">{t("visits.patientInspector.title")}</h2>
          </div>
          <button type="button" aria-label={t("visits.patientInspector.close")} onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </header>

        <div className="visits-inspector-body">
          <section className="visits-inspector-identity">
            <h3>{patient.name}</h3>
            <strong>{patient.reference}</strong>
            <small>{t("visits.patientInspector.authorizedContact")}</small>
            <span>{patient.contact ?? t("visits.fallback.notProvided")}</span>
          </section>

          <section className="visits-inspector-section">
            <h3>{t("visits.patientInspector.overview")}</h3>
            <dl>
              <div><dt>{t("visits.patientInspector.linkedBookings")}</dt><dd>{patient.appointments.length}</dd></div>
              <div><dt>{t("visits.patientInspector.nextVisit")}</dt><dd>{formatVisit(patient.nextVisit?.slotStartAt ?? null, locale, notScheduled)}</dd></div>
            </dl>
            <small>{t("visits.patientInspector.help")}</small>
          </section>

          <section className="visits-inspector-section">
            <h3>{t("visits.patientInspector.linkedAppointments")}</h3>
            <div className="patient-linked-visits">
              {patient.appointments.map((visit) => (
                <button key={visit.id} type="button" onClick={() => onOpenVisit(visit.id)}>
                  <CalendarDays size={16} aria-hidden="true" />
                  <span>
                    <strong>{formatVisit(visit.slotStartAt, locale, notScheduled)}</strong>
                    <small>{visit.resourceName ?? t("visits.fallback.unassigned")} · {t(`visits.status.${visit.status}`)}</small>
                  </span>
                </button>
              ))}
            </div>
          </section>
        </div>
      </aside>
    </>
  );
}
