import { IdentityLabel } from "../../components/ui/IdentityAvatar";
import {
  receptionText,
  receptionLocale,
  useReceptionTranslation,
} from "./reception-i18n";
import type { ReceptionQueueEntry } from "./queue-types";

interface QueueEntryCardProps {
  entry: ReceptionQueueEntry;
  isSelected: boolean;
  onSelect: (entryId: string) => void;
}

function getStatusLabel(status: ReceptionQueueEntry["status"]) {
  if (status === "CALLED") return receptionText("Called");
  if (status === "IN_PROGRESS") return receptionText("In progress");
  return receptionText("Waiting");
}

function formatArrivalTime(enqueuedAt: string, timeZone: string) {
  const time = new Intl.DateTimeFormat(receptionLocale(), {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone,
  }).format(new Date(enqueuedAt));

  return receptionText("In {{time}}", { time });
}

export function QueueEntryCard({
  entry,
  isSelected,
  onSelect,
}: QueueEntryCardProps) {
  const { timeZone } = useReceptionTranslation();
  const statusClass = entry.status.toLowerCase().replace("_", "-");

  return (
    <button
      type="button"
      className={["queue-entry-card", statusClass, isSelected ? "selected" : ""]
        .filter(Boolean)
        .join(" ")}
      aria-pressed={isSelected}
      onClick={() => onSelect(entry.id)}
    >
      <strong>
        <IdentityLabel
          name={entry.patientName}
          src={entry.patientAvatarUrl}
          size={28}
        />
      </strong>

      <span className="queue-entry-details">
        <span className="queue-entry-status">
          {getStatusLabel(entry.status)}
        </span>

        <time dateTime={entry.enqueuedAt}>
          {formatArrivalTime(entry.enqueuedAt, timeZone)}
        </time>
      </span>
    </button>
  );
}

