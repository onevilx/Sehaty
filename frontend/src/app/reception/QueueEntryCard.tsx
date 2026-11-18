import type { ReceptionQueueEntry } from "./queue-types";
import { useTranslation } from "react-i18next";

interface QueueEntryCardProps {
  entry: ReceptionQueueEntry;
  isSelected: boolean;
  onSelect: (entryId: string) => void;
}

function formatArrivalTime(enqueuedAt: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Africa/Casablanca",
  }).format(new Date(enqueuedAt));
}

export function QueueEntryCard({
  entry,
  isSelected,
  onSelect,
}: QueueEntryCardProps) {
  const { t, i18n } = useTranslation("reception");
  const locale = (i18n.language || "en").startsWith("ar") ? "ar-MA" : "en-GB";
  const statusClass = entry.status.toLowerCase().replace("_", "-");

  return (
    <button
      type="button"
      className={[
        "queue-entry-card",
        statusClass,
        isSelected ? "selected" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      aria-pressed={isSelected}
      onClick={() => onSelect(entry.id)}
    >
      <strong>{entry.patientName}</strong>

      <span className="queue-entry-details">
        <span className="queue-entry-status">
          {t(`queue.entryStatus.${entry.status}`)}
        </span>

        <time dateTime={entry.enqueuedAt}>
          {t("queue.checkedInAt", {
            time: formatArrivalTime(entry.enqueuedAt, locale),
          })}
        </time>
      </span>
    </button>
  );
}
