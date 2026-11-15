import { useState } from "react";

import { ArrivalsDesk } from "./ArrivalsDesk";
import { QueueConnectionStatus } from "./QueueConnectionStatus";
import { QueuePatientQuickView } from "./QueuePatientQuickView";
import { QueueResourceColumn } from "./QueueResourceColumn";
import { useReceptionQueue } from "./useReceptionQueue";

type ResourceFilter = "all" | "doctor" | "machine";

const RESOURCE_FILTERS: Array<{
  label: string;
  value: ResourceFilter;
}> = [
  { label: "All", value: "all" },
  { label: "Doctors", value: "doctor" },
  { label: "Machines", value: "machine" },
];

export default function ReceptionQueuePage() {
  const now = new Date();
  const [resourceFilter, setResourceFilter] = useState<ResourceFilter>("all");
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [isArrivalsOpen, setIsArrivalsOpen] = useState(false);
  const {
    resources,
    approvedArrivals,
    isLoading,
    errorMessage,
    actionError,
    checkingInId,
    connectionState,
    refresh,
    checkIn,
  } = useReceptionQueue();

  const allEntries = resources.flatMap((resource) => resource.entries);
  const summary = {
    waiting: allEntries.filter((entry) => entry.status === "WAITING").length,
    called: allEntries.filter((entry) => entry.status === "CALLED").length,
    inProgress: allEntries.filter((entry) => entry.status === "IN_PROGRESS")
      .length,
    activeResources: resources.filter(
      (resource) => resource.status === "ONLINE",
    ).length,
  };
  const visibleResources = resources.filter((resource) => {
    if (resourceFilter === "all") return true;
    if (resourceFilter === "doctor") return resource.type === "DOCTOR";
    return resource.type === "MACHINE";
  });
  const selectedQueueItem = resources
    .flatMap((resource) =>
      resource.entries.map((entry) => ({ entry, resource })),
    )
    .find(({ entry }) => entry.id === selectedEntryId);

  const clinicWeekday = new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    timeZone: "Africa/Casablanca",
  }).format(now);
  const clinicCalendarDate = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    timeZone: "Africa/Casablanca",
  }).format(now);
  const clinicDate = `${clinicWeekday}, ${clinicCalendarDate}`;

  return (
    <section className="live-queue-page">
      <header className="live-queue-heading">
        <h1>Live Queue</h1>

        <time dateTime={now.toISOString()}>{clinicDate}</time>

        <button
          type="button"
          className="live-queue-check-in"
          onClick={() => setIsArrivalsOpen(true)}
        >
          Check in patient
        </button>
      </header>

      <div className="live-queue-summary" aria-label="Live queue summary">
        <div className="live-queue-summary-item">
          <strong>{summary.waiting}</strong>
          <span>waiting</span>
        </div>

        <div className="live-queue-summary-item">
          <strong>{summary.called}</strong>
          <span>called</span>
        </div>

        <div className="live-queue-summary-item">
          <strong>{summary.inProgress}</strong>
          <span>in progress</span>
        </div>

        <div className="live-queue-summary-item">
          <strong>{summary.activeResources}</strong>
          <span>active resources</span>
        </div>

        <QueueConnectionStatus state={connectionState} />
      </div>
      <div
        className="live-queue-filters"
        role="group"
        aria-label="Filter queue resources"
      >
        {RESOURCE_FILTERS.map((filter) => {
          const isActive = resourceFilter === filter.value;

          return (
            <button
              key={filter.value}
              type="button"
              className={
                isActive ? "live-queue-filter active" : "live-queue-filter"
              }
              aria-pressed={isActive}
              onClick={() => setResourceFilter(filter.value)}
            >
              {filter.label}
            </button>
          );
        })}
      </div>

      <div className="live-queue-board" aria-label="Resource queues">
        {isLoading ? (
          <div className="live-queue-state">Loading clinic queues…</div>
        ) : errorMessage ? (
          <div className="live-queue-state error" role="alert">
            <strong>Queue data could not be loaded</strong>
            <span>{errorMessage}</span>
            <button type="button" onClick={() => void refresh()}>
              Try again
            </button>
          </div>
        ) : visibleResources.length === 0 ? (
          <div className="live-queue-state">
            No {resourceFilter === "all" ? "active" : resourceFilter} resources
            found.
          </div>
        ) : (
          <div className="live-queue-board-track">
            {visibleResources.map((resource) => (
              <QueueResourceColumn
                key={resource.id}
                resource={resource}
                selectedEntryId={selectedEntryId}
                onSelectEntry={setSelectedEntryId}
              />
            ))}
          </div>
        )}
      </div>

      <ArrivalsDesk
        arrivals={approvedArrivals}
        isOpen={isArrivalsOpen}
        isLoading={isLoading}
        checkingInId={checkingInId}
        errorMessage={actionError}
        onToggle={() => setIsArrivalsOpen((current) => !current)}
        onCheckIn={checkIn}
      />

      {selectedQueueItem && (
        <QueuePatientQuickView
          entry={selectedQueueItem.entry}
          resource={selectedQueueItem.resource}
          onClose={() => setSelectedEntryId(null)}
        />
      )}
    </section>
  );
}
