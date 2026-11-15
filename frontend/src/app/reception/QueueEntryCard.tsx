import type { ReceptionQueueEntry } from "./queue-types";

interface QueueEntryCardProps {
  entry: ReceptionQueueEntry;
  isSelected: boolean;
  onSelect: (entryId: string) => void;
}

function getStatusLabel(status: ReceptionQueueEntry["status"]) {
  if (status === "CALLED") return "Called";
  if (status === "IN_PROGRESS") return "In progress";
  return "Waiting";
}

function formatArrivalTime(enqueuedAt: string) {
  const time = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Africa/Casablanca",
  }).format(new Date(enqueuedAt));

  return `In ${time}`;
}

export function QueueEntryCard({
  entry,
  isSelected,
  onSelect,
}: QueueEntryCardProps) {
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
          {getStatusLabel(entry.status)}
        </span>

        <time dateTime={entry.enqueuedAt}>
          {formatArrivalTime(entry.enqueuedAt)}
        </time>
      </span>
    </button>
  );
}
