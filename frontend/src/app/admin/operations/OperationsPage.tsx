import { IdentityLabel } from "../../../components/ui/IdentityAvatar";
import { EmptyState } from "../../../components/ui/EmptyState";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { useLoad } from "../../../hooks/useLoad";
import { useLiveAnalytics } from "../../../hooks/useLiveAnalytics";
import { InlineState } from "../../../components/ui/InlineState";
import { SButton } from "../../../components/ui/SButton";
import { RefreshButton } from "../../../components/ui/RefreshButton";
import { AppCard } from "../../../components/ui/AppCard";
import {
  OverviewAccess,
  OverviewIcon,
  OverviewLoading,
  ResourceAvailability,
  ResourceIdentity,
  overviewDate,
  overviewNumber,
} from "../shared/OverviewShared";
import type { OperationsData } from "../shared/overview-types";

const stages = [
  "scheduled",
  "waiting",
  "called",
  "inService",
  "completed",
] as const;
const stageIcons = ["calendar", "waiting", "called", "pulse", "completed"];

function Operations() {
  const { t, i18n } = useTranslation();
  const { data, loading, error, reload } = useLoad<OperationsData>(
    "/analytics/operations",
  );
  useLiveAnalytics(reload);
  const number = (value: number | null) => overviewNumber(value, i18n.language);
  if (loading && !data)
    return <OverviewLoading title={t("shell.operations")} />;
  if (!data)
    return (
      <section className="admin-overview">
        <InlineState
          type="error"
          title={t("adminOverview.operationsError")}
          message={t("common.requestFailed")}
          action={{ label: t("common.retry"), onClick: () => void reload() }}
        />
      </section>
    );
  const attention = data.resources.filter(
    (resource) => resource.status !== "ONLINE",
  );
  const online = data.resources.filter(
    (resource) => resource.status === "ONLINE",
  ).length;
  const partial = Object.values(data.modules).some((ready) => !ready);
  const metrics = [
    {
      label: "todayBookings",
      value: data.bookingsToday,
      help: "appointmentDay",
      icon: "calendar",
    },
    {
      label: "patientsWaiting",
      value: data.patientsWaiting,
      help: "waitingNow",
      icon: "waiting",
    },
    {
      label: "averageWait",
      value: data.averageWaitMin,
      help:
        data.averageWaitMin === null ? "queueTimingUnavailable" : "elapsedWait",
      icon: "pulse",
    },
    {
      label: "completedVisits",
      value: data.completedVisits,
      help: "completedToday",
      icon: "completed",
    },
  ];
  return (
    <section className="admin-overview operations-overview" aria-busy={loading}>
      <div className="overview-heading">
        <div>
          <h1>{t("shell.operations")}</h1>
          <p>{t("adminOverview.operationsDescription")}</p>
        </div>
        <div className="admin-page-actions">
          <div className="overview-day">
            <OverviewIcon name="calendar20" />
            <span>
              <strong>
                {overviewDate(data.date, i18n.language, {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </strong>
              <small>
                {t("adminOverview.clinicTime", {
                  timezone: data.clinic.timezone,
                })}
              </small>
            </span>
          </div>
          <RefreshButton loading={loading} onClick={() => void reload()} />
        </div>
      </div>
      {error && (
        <div className="overview-alert" role="alert">
          {t("adminOverview.refreshFailed")}
          <SButton variant="secondary" onClick={() => void reload()}>
            {t("common.retry")}
          </SButton>
        </div>
      )}
      <div className="overview-kpis overview-kpis-four">
        {metrics.map((metric) => (
          <AppCard key={metric.label}>
            <div className="overview-kpi-label">
              <h2>{t(`adminOverview.${metric.label}`)}</h2>
              <span className="overview-kpi-icon">
                <OverviewIcon name={metric.icon} />
              </span>
            </div>
            <strong className="overview-metric">
              {number(metric.value)}
              {metric.label === "averageWait" && metric.value !== null && (
                <span> {t("common.minutes")}</span>
              )}
            </strong>
            <p>{t(`adminOverview.${metric.help}`)}</p>
          </AppCard>
        ))}
      </div>
      <AppCard>
        <h2 className="overview-card-title">
          {t("adminOverview.patientFlow")}
        </h2>
        <ol className="overview-flow">
          {stages.map((stage, index) => (
            <li key={stage}>
              <span className="overview-flow-icon">
                <OverviewIcon name={stageIcons[index]} />
              </span>
              <span>
                <small>{t(`adminOverview.flow.${stage}`)}</small>
                <strong>{number(data.flow[stage])}</strong>
              </span>
              {index < stages.length - 1 && (
                <span className="overview-flow-arrow" aria-hidden="true">
                  <OverviewIcon name="arrow" />
                </span>
              )}
            </li>
          ))}
        </ol>
      </AppCard>
      <div className="overview-operations-grid">
        <AppCard>
          <div className="overview-card-heading">
            <div>
              <h2>{t("adminOverview.todayResources")}</h2>
              <p>{t("adminOverview.workloadDescription")}</p>
            </div>
            <small>
              {t("adminOverview.onlineCount", {
                online: number(online),
                total: number(data.resources.length),
              })}
            </small>
          </div>
          {!data.resources.length ? (
            <EmptyState density="compact" title={t("adminOverview.noResources")} />
          ) : (
            <div className="overview-table-scroll">
              <table className="overview-table overview-roster">
                <thead>
                  <tr>
                    <th>{t("adminOverview.resource")}</th>
                    <th>{t("adminOverview.status")}</th>
                    <th>{t("adminOverview.booked")}</th>
                    <th>{t("adminOverview.capacity")}</th>
                    <th>{t("adminOverview.inService")}</th>
                    <th>
                      <span className="shell-sr-only">
                        {t("adminOverview.openSchedule")}
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.resources.map((resource) => (
                    <tr key={resource.id}>
                      <td>
                        <Link
                          to={`/admin/schedules?resourceId=${encodeURIComponent(resource.id)}&date=${data.date}`}
                          className="overview-resource-link"
                        >
                          <ResourceIdentity resource={resource} />
                        </Link>
                      </td>
                      <td>
                        <ResourceAvailability status={resource.status} />
                      </td>
                      <td>{number(resource.booked)}</td>
                      <td>
                        {resource.capacity === null ? (
                          "—"
                        ) : (
                          <span className="overview-capacity">
                            <span>{number(resource.capacity)}</span>
                            <span className="overview-progress">
                              <span
                                style={{
                                  width: `${Math.min(100, ((resource.booked ?? 0) / resource.capacity) * 100)}%`,
                                }}
                              />
                            </span>
                          </span>
                        )}
                      </td>
                      <td>
                        <span
                          className={
                            resource.inService ? "overview-service-count" : ""
                          }
                        >
                          {number(resource.inService)}
                        </span>
                      </td>
                      <td>
                        <Link
                          to={`/admin/schedules?resourceId=${encodeURIComponent(resource.id)}&date=${data.date}`}
                          aria-label={t("adminOverview.scheduleFor", {
                            name: resource.name,
                          })}
                          className="overview-row-action"
                        >
                          <OverviewIcon name="destination" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </AppCard>
        <AppCard>
          <div className="overview-card-heading">
            <div>
              <h2>{t("adminOverview.needsAttention")}</h2>
              <p>{t("adminOverview.attentionDescription")}</p>
            </div>
            <span className="overview-attention-count">
              {number(attention.length)}
            </span>
          </div>
          {attention.length ? (
            <ul className="overview-attention-list">
              {[...attention]
                .sort(
                  (a, b) =>
                    ["BROKEN", "MAINTENANCE", "PAUSED", "OFFLINE"].indexOf(
                      a.status,
                    ) -
                    ["BROKEN", "MAINTENANCE", "PAUSED", "OFFLINE"].indexOf(
                      b.status,
                    ),
                )
                .map((resource) => (
                  <li key={resource.id}>
                    <Link
                      to={`/admin/resources?resourceId=${encodeURIComponent(resource.id)}`}
                    >
                      <span
                        className={`overview-attention-marker overview-attention-${resource.status.toLowerCase()}`}
                      >
                        <strong dir="auto">
                          <IdentityLabel
                            name={resource.name}
                            src={resource.avatarUrl}
                            size={28}
                            type={resource.type}
                          />
                        </strong>
                        <small>
                          {t(`adminOverview.availability.${resource.status}`)}
                        </small>
                      </span>
                      <OverviewIcon name="destination" />
                    </Link>
                  </li>
                ))}
            </ul>
          ) : (
            <div className="overview-all-clear">
              <span className="overview-flow-icon">
                <OverviewIcon name="completed" />
              </span>
              <strong>{t("adminOverview.allClear")}</strong>
              <p>{t("adminOverview.allClearDescription")}</p>
            </div>
          )}
        </AppCard>
      </div>
      {partial && (
        <div className="overview-footer">
          <p role="status">{t("adminOverview.partialData")}</p>
        </div>
      )}
    </section>
  );
}

export default function OperationsPage() {
  return (
    <OverviewAccess>
      <Operations />
    </OverviewAccess>
  );
}

