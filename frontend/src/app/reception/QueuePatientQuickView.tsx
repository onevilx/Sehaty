import { useEffect } from "react";
import { X } from "lucide-react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";

import type {
  ReceptionQueueEntry,
  ReceptionQueueResource,
} from "./queue-types";

interface QueuePatientQuickViewProps {
  entry: ReceptionQueueEntry;
  resource: ReceptionQueueResource;
  onClose: () => void;
}

function formatClinicTime(value: string | null, locale: string, fallback: string) {
  if (!value) return fallback;

  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Africa/Casablanca",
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
  const { t, i18n } = useTranslation("reception");
  const locale = (i18n.language || "en").startsWith("ar") ? "ar-MA" : "en-GB";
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
          <h2 id="queue-quick-view-title">{entry.patientName}</h2>
          <button
            type="button"
            aria-label={t("queue.quickView.close")}
            onClick={onClose}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </header>

        <p className="queue-quick-reference">
          {getQueueReference(resource.name, entry.position)}
        </p>
        <strong className="queue-quick-resource">{resource.name}</strong>
        <span className={`queue-quick-status ${statusClass}`}>
          {t(`queue.entryStatus.${entry.status}`)}
        </span>

        <dl className="queue-quick-times">
          <div>
            <dt>{t("queue.quickView.scheduled")}</dt>
            <dd>
              {formatClinicTime(
                entry.scheduledAt,
                locale,
                t("queue.quickView.notScheduled"),
              )}
            </dd>
          </div>
          <div>
            <dt>{t("queue.quickView.checkedIn")}</dt>
            <dd>{formatClinicTime(entry.enqueuedAt, locale, "")}</dd>
          </div>
        </dl>

        <Link
          className="queue-quick-appointment"
          to={`/reception/reviews/${entry.bookingId}`}
          onClick={onClose}
        >
          {t("queue.quickView.viewAppointment")}
        </Link>
      </section>
    </div>
  );
}
