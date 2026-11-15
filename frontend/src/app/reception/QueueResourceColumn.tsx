import { QueueEntryCard } from "./QueueEntryCard";
import type { ReceptionQueueResource } from "./queue-types";

interface QueueResourceColumnProps {
  resource: ReceptionQueueResource;
  selectedEntryId: string | null;
  onSelectEntry: (entryId: string) => void;
}

function formatResourceStatus(status: ReceptionQueueResource["status"]) {
  return status.charAt(0) + status.slice(1).toLowerCase();
}

export function QueueResourceColumn({
  resource,
  selectedEntryId,
  onSelectEntry,
}: QueueResourceColumnProps) {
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
        <h2 id={headingId}>{resource.name}</h2>

        <div className="queue-resource-state">
          <span>{resource.type === "DOCTOR" ? "Doctor" : "Machine"}</span>
          <strong className={resource.status.toLowerCase()}>
            {formatResourceStatus(resource.status)}
          </strong>
        </div>

        {resource.status === "PAUSED" && resource.entries.length > 0 && (
          <small>Patients still waiting</small>
        )}
      </header>

      <div className="queue-resource-counts" aria-label="Resource queue totals">
        <span>
          <strong>{waitingCount}</strong> waiting
        </span>

        {calledCount > 0 && (
          <span className="called">
            <strong>{calledCount}</strong> called
          </span>
        )}

        {inProgressCount > 0 && (
          <span className="in-progress">
            <strong>{inProgressCount}</strong> in progress
          </span>
        )}
      </div>

      <div className="queue-resource-patients">
        {resource.entries.length === 0 ? (
          <div className="queue-resource-empty">No patients in queue</div>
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
