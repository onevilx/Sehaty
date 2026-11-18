import { useState } from "react";
import { useTranslation } from "react-i18next";

import { ArrivalsDesk } from "./ArrivalsDesk";
import { QueueConnectionStatus } from "./QueueConnectionStatus";
import { QueuePatientQuickView } from "./QueuePatientQuickView";
import { QueueResourceColumn } from "./QueueResourceColumn";
import { useReceptionQueue } from "./useReceptionQueue";

type ResourceFilter = "all" | "doctor" | "machine";

const RESOURCE_FILTERS: Array<{
  labelKey: string;
  value: ResourceFilter;
}> = [
  { labelKey: "queue.filters.all", value: "all" },
  { labelKey: "queue.filters.doctors", value: "doctor" },
  { labelKey: "queue.filters.machines", value: "machine" },
];

export default function ReceptionQueuePage() {
  const { t, i18n } = useTranslation("reception");
  const locale = (i18n.language || "en").startsWith("ar") ? "ar-MA" : "en-GB";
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

  const clinicWeekday = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    timeZone: "Africa/Casablanca",
  }).format(now);
  const clinicCalendarDate = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    timeZone: "Africa/Casablanca",
  }).format(now);
  const clinicDate = `${clinicWeekday}, ${clinicCalendarDate}`;

  return (
    <section className="live-queue-page">
      <header className="live-queue-heading">
        <h1>{t("queue.title")}</h1>

        <time dateTime={now.toISOString()}>{clinicDate}</time>

        <button
          type="button"
          className="live-queue-check-in"
          onClick={() => setIsArrivalsOpen(true)}
        >
          {t("today.checkIn.open")}
        </button>
      </header>

      <div className="live-queue-summary" aria-label={t("queue.summary.label")}>
        <div className="live-queue-summary-item">
          <strong>{summary.waiting}</strong>
          <span>{t("queue.summary.waiting")}</span>
        </div>

        <div className="live-queue-summary-item">
          <strong>{summary.called}</strong>
          <span>{t("queue.summary.called")}</span>
        </div>

        <div className="live-queue-summary-item">
          <strong>{summary.inProgress}</strong>
          <span>{t("queue.summary.inProgress")}</span>
        </div>

        <div className="live-queue-summary-item">
          <strong>{summary.activeResources}</strong>
          <span>{t("queue.summary.activeResources")}</span>
        </div>

        <QueueConnectionStatus state={connectionState} />
      </div>
      <div
        className="live-queue-filters"
        role="group"
        aria-label={t("queue.filters.label")}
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
              {t(filter.labelKey)}
            </button>
          );
        })}
      </div>

      <div className="live-queue-board" aria-label={t("queue.boardLabel")}>
        {isLoading ? (
          <div className="live-queue-state">{t("queue.loading")}</div>
        ) : errorMessage ? (
          <div className="live-queue-state error" role="alert">
            <strong>{t("queue.errorTitle")}</strong>
            <span>{errorMessage}</span>
            <button type="button" onClick={() => void refresh()}>
              {t("queue.retry")}
            </button>
          </div>
        ) : visibleResources.length === 0 ? (
          <div className="live-queue-state">
            {t(`queue.empty.${resourceFilter}`)}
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
