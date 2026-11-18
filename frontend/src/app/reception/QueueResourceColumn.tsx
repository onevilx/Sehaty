import { QueueEntryCard } from "./QueueEntryCard";
import type { ReceptionQueueResource } from "./queue-types";
import { useTranslation } from "react-i18next";

interface QueueResourceColumnProps {
  resource: ReceptionQueueResource;
  selectedEntryId: string | null;
  onSelectEntry: (entryId: string) => void;
}

export function QueueResourceColumn({
  resource,
  selectedEntryId,
  onSelectEntry,
}: QueueResourceColumnProps) {
  const { t } = useTranslation("reception");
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
          <span>{t(`queue.resourceType.${resource.type}`)}</span>
          <strong className={resource.status.toLowerCase()}>
            {t(`queue.resourceStatus.${resource.status}`)}
          </strong>
        </div>

        {resource.status === "PAUSED" && resource.entries.length > 0 && (
          <small>{t("queue.patientsStillWaiting")}</small>
        )}
      </header>

      <div
        className="queue-resource-counts"
        aria-label={t("queue.resourceTotals")}
      >
        <span>
          <strong>{waitingCount}</strong> {t("queue.summary.waiting")}
        </span>

        {calledCount > 0 && (
          <span className="called">
            <strong>{calledCount}</strong> {t("queue.summary.called")}
          </span>
        )}

        {inProgressCount > 0 && (
          <span className="in-progress">
            <strong>{inProgressCount}</strong> {t("queue.summary.inProgress")}
          </span>
        )}
      </div>

      <div className="queue-resource-patients">
        {resource.entries.length === 0 ? (
          <div className="queue-resource-empty">{t("queue.noPatients")}</div>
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
