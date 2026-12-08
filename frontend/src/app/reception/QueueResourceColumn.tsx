import { IdentityLabel } from "../../components/ui/IdentityAvatar";
import { ListOrdered } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import {
  receptionText,
  receptionStatus,
  useReceptionTranslation,
} from "./reception-i18n";
import { QueueEntryCard } from "./QueueEntryCard";
import type { ReceptionQueueResource } from "./queue-types";

interface QueueResourceColumnProps {
  resource: ReceptionQueueResource;
  selectedEntryId: string | null;
  onSelectEntry: (entryId: string) => void;
}

function formatResourceStatus(status: string) {
  return receptionStatus(status);
}

export function QueueResourceColumn({
  resource,
  selectedEntryId,
  onSelectEntry,
}: QueueResourceColumnProps) {
  useReceptionTranslation();
  const waitingCount = resource.entries.filter(
    (entry) => entry.status === "WAITING",
  ).length;
  const calledCount = resource.entries.filter(
    (entry) => entry.status === "CALLED",
  ).length;
  const inProgressCount = resource.entries.filter(
    (entry) => entry.status === "IN_PROGRESS",
  ).length;
  const headingId = `queue-resource-${resource.id}`;

  return (
    <section className="queue-resource-column" aria-labelledby={headingId}>
      <header className="queue-resource-header">
        <h2 id={headingId}>
          <IdentityLabel
            name={resource.name}
            src={resource.avatarUrl}
            type={resource.type}
            size={24}
          />
        </h2>

        <div className="queue-resource-state">
          <span>
            {resource.type === "DOCTOR"
              ? receptionText("Doctor")
              : receptionText("Machine")}
          </span>
          <strong className={resource.status.toLowerCase()}>
            {formatResourceStatus(resource.status)}
          </strong>
        </div>

        {resource.status === "PAUSED" && resource.entries.length > 0 && (
          <small>{receptionText("Patients still waiting")}</small>
        )}
      </header>

      <div
        className="queue-resource-counts"
        aria-label={receptionText("Resource queue totals")}
      >
        <span>
          <strong>{waitingCount}</strong> {receptionText("waiting")}
        </span>

        {calledCount > 0 && (
          <span className="called">
            <strong>{calledCount}</strong> {receptionText("called")}
          </span>
        )}

        {inProgressCount > 0 && (
          <span className="in-progress">
            <strong>{inProgressCount}</strong> {receptionText("in progress")}
          </span>
        )}
      </div>

      <div className="queue-resource-patients">
        {resource.entries.length === 0 ? (
          <EmptyState
            density="compact"
            icon={<ListOrdered />}
            title={receptionText("No patients in queue")}
          />
        ) : (
          resource.entries.map((entry) => (
            <QueueEntryCard
              key={entry.id}
              entry={entry}
              isSelected={selectedEntryId === entry.id}
              onSelect={onSelectEntry}
            />
          ))
        )}
      </div>
    </section>
  );
}

