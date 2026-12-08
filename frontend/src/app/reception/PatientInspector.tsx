import { IdentityLabel } from "../../components/ui/IdentityAvatar";
import { ShellIcon } from "../../components/layout/ShellIcon";
import {
  receptionText,
  receptionLocale,
  receptionStatus,
  useReceptionTranslation,
} from "./reception-i18n";
import { CalendarDays } from "lucide-react";

import type { ReceptionPatient } from "./visits-types";

interface PatientInspectorProps {
  patient: ReceptionPatient;
  onOpenVisit: (bookingId: string) => void;
  onClose: () => void;
}

function formatVisit(value: string | null, timeZone: string) {
  if (!value) return receptionText("Not scheduled");
  return new Intl.DateTimeFormat(receptionLocale(), {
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

export function PatientInspector({
  patient,
  onOpenVisit,
  onClose,
}: PatientInspectorProps) {
  const { timeZone } = useReceptionTranslation();
  return (
    <>
      <button
        type="button"
        className="visits-inspector-scrim"
        aria-label={receptionText("Close patient profile")}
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
            <span>{receptionText("PATIENT DIRECTORY")}</span>
            <h2 id="patient-inspector-title">
              {receptionText("Patient profile")}
            </h2>
          </div>
          <button
            className="shell-icon-button"
            type="button"
            aria-label={receptionText("Close patient profile")}
            onClick={onClose}
          >
            <ShellIcon name="close" />
          </button>
        </header>

        <div className="visits-inspector-body">
          <section className="visits-inspector-identity">
            <h3>
              <IdentityLabel
                name={patient.name}
                src={patient.avatarUrl}
                size={28}
              />
            </h3>
            <strong>{patient.reference}</strong>
            <small>{receptionText("Authorized contact")}</small>
            <span>{patient.contact ?? receptionText("Not provided")}</span>
          </section>

          <section className="visits-inspector-section">
            <h3>{receptionText("Appointment overview")}</h3>
            <dl>
              <div>
                <dt>{receptionText("Linked bookings")}</dt>
                <dd>{patient.appointments.length}</dd>
              </div>
              <div>
                <dt>{receptionText("Next visit")}</dt>
                <dd>
                  {formatVisit(
                    patient.nextVisit?.slotStartAt ?? null,
                    timeZone,
                  )}
                </dd>
              </div>
            </dl>
            <small>
              {receptionText(
                "Each visit has its own documents and conversation.",
              )}
            </small>
          </section>

          <section className="visits-inspector-section">
            <h3>{receptionText("Linked appointments")}</h3>
            <div className="patient-linked-visits">
              {patient.appointments.map((visit) => (
                <button
                  key={visit.id}
                  type="button"
                  onClick={() => onOpenVisit(visit.id)}
                >
                  <CalendarDays size={16} aria-hidden="true" />
                  <span>
                    <strong>{formatVisit(visit.slotStartAt, timeZone)}</strong>
                    <small>
                      <IdentityLabel
                        name={visit.resourceName}
                        src={visit.resourceAvatarUrl}
                        type={visit.resourceType}
                        size={24}
                      >
                        {visit.resourceName ?? receptionText("Unassigned")}
                      </IdentityLabel>{" "}
                      · {humanize(visit.status)}
                    </small>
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

