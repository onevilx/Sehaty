import { IdentityLabel } from "../../components/ui/IdentityAvatar";
import { ShellIcon } from "../../components/layout/ShellIcon";
import {
  receptionText,
  receptionLocale,
  receptionStatus,
  useReceptionTranslation,
} from "./reception-i18n";
import { useEffect } from "react";

import { SButtonLink } from "../../components/ui/SButton";

import type {
  ReceptionQueueEntry,
  ReceptionQueueResource,
} from "./queue-types";

interface QueuePatientQuickViewProps {
  entry: ReceptionQueueEntry;
  resource: ReceptionQueueResource;
  onClose: () => void;
}

function formatStatus(status: string) {
  return receptionStatus(status);
}

function formatClinicTime(value: string | null, timeZone: string) {
  if (!value) return receptionText("Not scheduled");

  return new Intl.DateTimeFormat(receptionLocale(), {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone,
  }).format(new Date(value));
}

function getQueueReference(resourceName: string, position: number) {
  const resourceCode = resourceName
    .replace(/^dr\.?\s+/i, "")
    .trim()
    .charAt(0)
    .toUpperCase();

  return `Q-${resourceCode || "R"}${String(position).padStart(2, "0")}`;
}

export function QueuePatientQuickView({
  entry,
  resource,
  onClose,
}: QueuePatientQuickViewProps) {
  const { timeZone } = useReceptionTranslation();
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const statusClass = entry.status.toLowerCase().replace("_", "-");

  return (
    <div
      className="queue-quick-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="queue-quick-view"
        role="dialog"
        aria-modal="true"
        aria-labelledby="queue-quick-view-title"
      >
        <header className="queue-quick-header">
          <h2 id="queue-quick-view-title">
            <IdentityLabel
              name={entry.patientName}
              src={entry.patientAvatarUrl}
              size={28}
            />
          </h2>
          <button
            className="shell-icon-button"
            type="button"
            aria-label={receptionText("Close patient details")}
            onClick={onClose}
          >
            <ShellIcon name="close" />
          </button>
        </header>

        <p className="queue-quick-reference">
          {getQueueReference(resource.name, entry.position)}
        </p>
        <strong className="queue-quick-resource">
          <IdentityLabel
            name={resource.name}
            src={resource.avatarUrl}
            type={resource.type}
            size={24}
          />
        </strong>
        <span className={`queue-quick-status ${statusClass}`}>
          {formatStatus(entry.status)}
        </span>

        <dl className="queue-quick-times">
          <div>
            <dt>{receptionText("Scheduled visit")}</dt>
            <dd>{formatClinicTime(entry.scheduledAt, timeZone)}</dd>
          </div>
          <div>
            <dt>{receptionText("Checked in")}</dt>
            <dd>{formatClinicTime(entry.enqueuedAt, timeZone)}</dd>
          </div>
        </dl>

        <SButtonLink
          variant="secondary"
          block
          className="queue-quick-appointment"
          to={`/reception/reviews/${entry.bookingId}`}
          onClick={onClose}
        >
          {receptionText("View Appointment")}
        </SButtonLink>
      </section>
    </div>
  );
}

