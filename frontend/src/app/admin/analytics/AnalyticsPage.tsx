import { IdentityLabel } from "../../../components/ui/IdentityAvatar";
import { EmptyState } from "../../../components/ui/EmptyState";
import { useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useLoad } from "../../../hooks/useLoad";
import { InlineState } from "../../../components/ui/InlineState";
import { SButton } from "../../../components/ui/SButton";
import { RefreshButton } from "../../../components/ui/RefreshButton";
import { AppCard } from "../../../components/ui/AppCard";
import {
  OverviewAccess,
  OverviewIcon,
  OverviewLoading,
  overviewRange,
  overviewNumber,
  ResourceIdentity,
} from "../shared/OverviewShared";
import {
  BookingValues,
  DateRangeDialog,
  ResourceFilter,
} from "./AnalyticsControls";
import { BookingOutcomes, BookingTrend } from "./AnalyticsCharts";
import { useLiveAnalytics } from "../../../hooks/useLiveAnalytics";
import { useAuthenticatedRequest } from "../../../api/useAuthenticatedRequest";
import { downloadAnalytics } from "./analytics-export";
import type {
  AnalyticsData,
  AnalyticsResource,
} from "../shared/overview-types";

type Sort = "name" | "totalBookings" | "completedVisits";

function Analytics() {
  const { t, i18n } = useTranslation();
  const [params, setParams] = useSearchParams();
  const range = params.get("range") || "7";
  const resourceId = params.get("resourceId") || "";
  const query = new URLSearchParams({ range });
  if (range === "custom") {
    query.set("from", params.get("from") || "");
    query.set("to", params.get("to") || "");
  }
  if (resourceId) query.set("resourceId", resourceId);
  const { data, loading, error, reload } = useLoad<AnalyticsData>(
    `/analytics/overview?${query}`,
  );
  useLiveAnalytics(reload);
  const request = useAuthenticatedRequest();
  const [exporting, setExporting] = useState(false);
  const [exportFailed, setExportFailed] = useState(false);
  async function exportData(format: "csv" | "json") {
    setExporting(true);
    setExportFailed(false);
    try {
      const snapshot = await request<AnalyticsData>(
        `/analytics/export?${query}`,
      );
      downloadAnalytics(snapshot, format);
    } catch {
      setExportFailed(true);
    } finally {
      setExporting(false);
    }
  }
  const [datesOpen, setDatesOpen] = useState(false);
  const [sort, setSort] = useState<Sort>("totalBookings");
  const [ascending, setAscending] = useState(false);
  const tableRef = useRef<HTMLHeadingElement>(null);
  const number = (value: number | null) => overviewNumber(value, i18n.language);
  function update(next: Record<string, string>) {
    const updated = new URLSearchParams(params);
    for (const [key, value] of Object.entries(next)) {
      if (value) updated.set(key, value);
      else updated.delete(key);
    }
    setParams(updated);
  }
  function sortBy(column: Sort) {
    if (sort === column) setAscending(!ascending);
    else {
      setSort(column);
      setAscending(column === "name");
    }
  }
  if (loading && !data)
    return <OverviewLoading title={t("adminOverview.analytics")} />;
  if (!data)
    return (
      <section className="admin-overview">
        <InlineState
          type="error"
          title={t("adminOverview.analyticsError")}
          message={t("common.requestFailed")}
          action={{ label: t("common.retry"), onClick: () => void reload() }}
        />
      </section>
    );
  const rows = [...data.resources].sort((a, b) => {
    const comparison =
      sort === "name"
        ? a.name.localeCompare(b.name, i18n.language)
        : a[sort] - b[sort];
    return (
      (ascending ? comparison : -comparison) ||
      a.name.localeCompare(b.name, i18n.language)
    );
  });
  const maximum = Math.max(
    1,
    ...data.resources.map((item) => item.totalBookings),
  );
  const dateRange = overviewRange(data.from, data.to, i18n.language);
  const sortHeader = (column: Sort, label: string) => (
    <th
      aria-sort={
        sort === column ? (ascending ? "ascending" : "descending") : "none"
      }
    >
      <button type="button" onClick={() => sortBy(column)}>
        {label}
        {sort === column && (
          <span aria-hidden="true"> {ascending ? "↑" : "↓"}</span>
        )}
      </button>
    </th>
  );
  const resourceLink = (resource: AnalyticsResource) =>
    `/admin/resources?resourceId=${encodeURIComponent(resource.id)}`;
  return (
    <section className="admin-overview analytics-overview" aria-busy={loading}>
      <div className="overview-heading">
        <div>
          <h1>{t("adminOverview.analytics")}</h1>
          <p>{t("adminOverview.analyticsDescription")}</p>
        </div>
        <div className="overview-chart-actions">
          <SButton
            variant="secondary"
            disabled={exporting || loading}
            onClick={() => void exportData("csv")}
          >
            {t("adminOverview.exportCsv")}
          </SButton>
          <SButton
            variant="secondary"
            disabled={exporting || loading}
            onClick={() => void exportData("json")}
          >
            {t("adminOverview.exportJson")}
          </SButton>
          <RefreshButton loading={loading} onClick={() => void reload()} />
        </div>
      </div>
      {exporting && <p role="status">{t("adminOverview.exporting")}</p>}
      {exportFailed && <p role="alert">{t("adminOverview.exportFailed")}</p>}
      <div className="overview-toolbar">
        <div
          className="overview-filters"
          role="group"
          aria-label={t("adminOverview.analyticsFilters")}
        >
          <SButton
            variant={range === "7" ? "primary" : "secondary"}
            aria-pressed={range === "7"}
            onClick={() => update({ range: "7", from: "", to: "" })}
          >
            {t("adminOverview.last7")}
          </SButton>
          <SButton
            variant={range === "30" ? "primary" : "secondary"}
            aria-pressed={range === "30"}
            onClick={() => update({ range: "30", from: "", to: "" })}
          >
            {t("adminOverview.last30")}
          </SButton>
          <SButton
            variant={range === "custom" ? "primary" : "secondary"}
            aria-pressed={range === "custom"}
            onClick={() => setDatesOpen(true)}
          >
            {t("adminOverview.customRange")}
            <OverviewIcon name="calendar" />
          </SButton>
          <ResourceFilter
            resources={data.resourceOptions}
            value={resourceId}
            onChange={(id) => update({ resourceId: id })}
          />
        </div>
        <div className="overview-range-label">
          <strong>{dateRange}</strong>
          <small>
            {t("adminOverview.clinicTime", { timezone: data.clinic.timezone })}
          </small>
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
      <div className="overview-kpis">
        {[
          { label: "totalBookings", value: data.totalBookings },
          { label: "completedVisits", value: data.completedVisits },
          { label: "averageWait", value: data.averageWaitMin },
        ].map((metric) => (
          <AppCard key={metric.label}>
            <h2 className="overview-kpi-title">
              {t(`adminOverview.${metric.label}`)}
            </h2>
            <div className="overview-kpi-value">
              <strong className="overview-metric">
                {number(metric.value)}
              </strong>
              {metric.label === "averageWait" && metric.value === null && (
                <small>{t("adminOverview.historyUnavailable")}</small>
              )}
            </div>
          </AppCard>
        ))}
      </div>
      {!data.totalBookings ? (
        !error && !loading && (
          <AppCard>
            <EmptyState
              density="compact"
              icon={<OverviewIcon name="calendar20" />}
              title={t("adminOverview.noBookings")}
              message={t("adminOverview.noBookingsHelp")}
              action={resourceId ? {
                label: t("adminOverview.allResources"),
                onClick: () => update({ resourceId: "" }),
              } : undefined}
            />
          </AppCard>
        )
      ) : (
        <>
          <div className="overview-analytics-grid">
            <AppCard>
              <div className="overview-card-heading">
                <div>
                  <h2>{t("adminOverview.bookingTrends")}</h2>
                  <p>
                    {dateRange} ·{" "}
                    {t(
                      data.range === "30"
                        ? "adminOverview.groupedBookings"
                        : "adminOverview.dailyBookings",
                    )}
                  </p>
                </div>
                <div className="overview-chart-actions">
                  <SButton
                    variant="secondary"
                    onClick={() => {
                      tableRef.current?.scrollIntoView({
                        behavior: window.matchMedia?.(
                          "(prefers-reduced-motion: reduce)",
                        ).matches
                          ? "auto"
                          : "smooth",
                        block: "start",
                      });
                      tableRef.current?.focus({ preventScroll: true });
                    }}
                  >
                    {t("adminOverview.resourceTable")}
                  </SButton>
                  <BookingValues data={data} />
                </div>
              </div>
              <BookingTrend series={data.series} />
            </AppCard>
            <AppCard>
              <div className="overview-card-heading">
                <div>
                  <h2>{t("adminOverview.bookingsByResource")}</h2>
                  <p>{t("adminOverview.doctorsEquipment")}</p>
                </div>
              </div>
              <ul className="overview-resource-bars">
                {data.resources.map((resource) => (
                  <li key={resource.id}>
                    <Link to={resourceLink(resource)}>
                      <div>
                        <ResourceIdentity resource={resource} />
                        <strong>{number(resource.totalBookings)}</strong>
                        <OverviewIcon name="destination" />
                      </div>
                      <span className="overview-progress">
                        <span
                          style={{
                            width: `${(resource.totalBookings / maximum) * 100}%`,
                          }}
                        />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </AppCard>
          </div>
          <div className="overview-secondary-grid">
            <AppCard>
              <h2 className="overview-card-title">
                {t("adminOverview.patientWait")}
              </h2>
              <div className="overview-wait-unavailable">
                <OverviewIcon name="pulse" />
                <div>
                  <strong>{t("adminOverview.noWaitHistory")}</strong>
                  <p>{t("adminOverview.waitHistoryHelp")}</p>
                </div>
              </div>
            </AppCard>
            <AppCard>
              <div className="overview-card-heading">
                <div>
                  <h2>{t("adminOverview.bookingOutcomes")}</h2>
                  <p>{t("adminOverview.latestStatus")}</p>
                </div>
              </div>
              <BookingOutcomes data={data} />
            </AppCard>
          </div>
          <AppCard>
            <div className="overview-card-heading">
              <div>
                <h2
                  ref={tableRef}
                  tabIndex={-1}
                  className="overview-table-heading"
                >
                  {t("adminOverview.detailedBreakdown")}
                </h2>
                <p>{t("adminOverview.breakdownDescription")}</p>
              </div>
            </div>
            <div className="overview-table-scroll">
              <table className="overview-table overview-breakdown">
                <thead>
                  <tr>
                    {sortHeader("name", t("adminOverview.resource"))}
                    <th>{t("adminOverview.type")}</th>
                    {sortHeader(
                      "totalBookings",
                      t("adminOverview.totalBookings"),
                    )}
                    {sortHeader(
                      "completedVisits",
                      t("adminOverview.completedVisits"),
                    )}
                    <th>{t("adminOverview.avgWait")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((resource) => (
                    <tr key={resource.id}>
                      <td>
                        <Link to={resourceLink(resource)} dir="auto">
                          <IdentityLabel
                            name={resource.name}
                            src={resource.avatarUrl}
                            size={24}
                            type={resource.type}
                          />
                        </Link>
                      </td>
                      <td>{t(`adminOverview.types.${resource.type}`)}</td>
                      <td>{number(resource.totalBookings)}</td>
                      <td>{number(resource.completedVisits)}</td>
                      <td>{number(resource.averageWaitMin)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th colSpan={2}>{t("adminOverview.total")}</th>
                    <td>{number(data.totalBookings)}</td>
                    <td>{number(data.completedVisits)}</td>
                    <td>{number(data.averageWaitMin)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </AppCard>
        </>
      )}
      {datesOpen && (
        <DateRangeDialog
          key={`${data.from}-${data.to}`}
          open={datesOpen}
          onOpenChange={setDatesOpen}
          from={data.from}
          to={data.to}
          onApply={(from, to) => update({ range: "custom", from, to })}
        />
      )}
    </section>
  );
}

export default function AnalyticsPage() {
  return (
    <OverviewAccess>
      <Analytics />
    </OverviewAccess>
  );
}

