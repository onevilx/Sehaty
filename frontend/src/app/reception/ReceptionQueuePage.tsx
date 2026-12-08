import { ListOrdered } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import { SButton } from "../../components/ui/SButton";
import { RefreshButton } from "../../components/ui/RefreshButton";
import {
  receptionText,
  receptionLocale,
  receptionError,
  useReceptionTranslation,
} from "./reception-i18n";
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
  const { timeZone } = useReceptionTranslation();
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
    canCheckIn,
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

  const clinicWeekday = new Intl.DateTimeFormat(receptionLocale(), {
    weekday: "long",
    timeZone,
  }).format(now);
  const clinicCalendarDate = new Intl.DateTimeFormat(receptionLocale(), {
    day: "numeric",
    month: "long",
    timeZone,
  }).format(now);
  const clinicDate = `${clinicWeekday}, ${clinicCalendarDate}`;

  return (
    <section className="live-queue-page">
      <header className="live-queue-heading">
        <h1>{receptionText("Live Queue")}</h1>

        <time dateTime={now.toISOString()}>{clinicDate}</time>

        <SButton
          variant="primary"
          type="button"
          className="live-queue-check-in"
          disabled={!canCheckIn}
          onClick={() => setIsArrivalsOpen(true)}
        >
          {receptionText("Check in patient")}
        </SButton>
        <RefreshButton loading={isLoading} onClick={() => void refresh()} />
      </header>

      <div
        className="live-queue-summary"
        aria-label={receptionText("Live queue summary")}
      >
        <div className="live-queue-summary-item">
          <strong>{summary.waiting}</strong>
          <span>{receptionText("waiting")}</span>
        </div>

        <div className="live-queue-summary-item">
          <strong>{summary.called}</strong>
          <span>{receptionText("called")}</span>
        </div>

        <div className="live-queue-summary-item">
          <strong>{summary.inProgress}</strong>
          <span>{receptionText("in progress")}</span>
        </div>

        <div className="live-queue-summary-item">
          <strong>{summary.activeResources}</strong>
          <span>{receptionText("active resources")}</span>
        </div>

        <QueueConnectionStatus state={connectionState} />
      </div>
      <div
        className="live-queue-filters"
        role="group"
        aria-label={receptionText("Filter queue resources")}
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
              {receptionText(filter.label)}
            </button>
          );
        })}
      </div>

      <div
        className="live-queue-board"
        aria-label={receptionText("Resource queues")}
      >
        {isLoading ? (
          <div className="live-queue-state">
            {receptionText("Loading clinic queues…")}
          </div>
        ) : errorMessage ? (
          <div className="live-queue-state error" role="alert">
            <strong>{receptionText("Queue data could not be loaded")}</strong>
            <span>{receptionError(errorMessage)}</span>
            <SButton
              variant="secondary"
              type="button"
              onClick={() => void refresh()}
            >
              {receptionText("Try again")}
            </SButton>
          </div>
        ) : visibleResources.length === 0 ? (
          <EmptyState
            icon={<ListOrdered />}
            title={receptionText(resourceFilter === "all"
              ? "No active resources found."
              : resourceFilter === "doctor"
                ? "No doctor resources found."
                : "No machine resources found.")}
          />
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

      {canCheckIn ? (
        <ArrivalsDesk
          arrivals={approvedArrivals}
          isOpen={isArrivalsOpen}
          isLoading={isLoading}
          checkingInId={checkingInId}
          errorMessage={receptionError(actionError)}
          onToggle={() => setIsArrivalsOpen((current) => !current)}
          onCheckIn={checkIn}
        />
      ) : null}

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

