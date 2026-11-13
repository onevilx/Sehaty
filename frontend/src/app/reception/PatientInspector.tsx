import { CalendarDays, X } from "lucide-react";

import type { ReceptionPatient } from "./visits-types";

interface PatientInspectorProps {
  patient: ReceptionPatient;
  onOpenVisit: (bookingId: string) => void;
  onClose: () => void;
}

function formatVisit(value: string | null) {
  if (!value) return "Not scheduled";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Africa/Casablanca",
  }).format(new Date(value));
}

function humanize(value: string) {
  return value.toLowerCase().replaceAll("_", " ");
}

export function PatientInspector({
  patient,
  onOpenVisit,
  onClose,
}: PatientInspectorProps) {
  return (
    <>
      <button
        type="button"
        className="visits-inspector-scrim"
        aria-label="Close patient profile"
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
            <span>PATIENT DIRECTORY</span>
            <h2 id="patient-inspector-title">Patient profile</h2>
          </div>
          <button type="button" aria-label="Close patient profile" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </header>

        <div className="visits-inspector-body">
          <section className="visits-inspector-identity">
            <h3>{patient.name}</h3>
            <strong>{patient.reference}</strong>
            <small>Authorized contact</small>
            <span>{patient.contact ?? "Not provided"}</span>
          </section>

          <section className="visits-inspector-section">
            <h3>Appointment overview</h3>
            <dl>
              <div><dt>Linked bookings</dt><dd>{patient.appointments.length}</dd></div>
              <div><dt>Next visit</dt><dd>{formatVisit(patient.nextVisit?.slotStartAt ?? null)}</dd></div>
            </dl>
            <small>Each visit has its own documents and conversation.</small>
          </section>

          <section className="visits-inspector-section">
            <h3>Linked appointments</h3>
            <div className="patient-linked-visits">
              {patient.appointments.map((visit) => (
                <button key={visit.id} type="button" onClick={() => onOpenVisit(visit.id)}>
                  <CalendarDays size={16} aria-hidden="true" />
                  <span>
                    <strong>{formatVisit(visit.slotStartAt)}</strong>
                    <small>{visit.resourceName ?? "Unassigned"} · {humanize(visit.status)}</small>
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
