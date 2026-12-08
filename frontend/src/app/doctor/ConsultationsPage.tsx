import { IdentityLabel } from "../../components/ui/IdentityAvatar";
import { EmptyState } from "../../components/ui/EmptyState";
import { useEffect, useRef, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useLoad } from "./useLoad";
import { useBookingUpdates } from "../../hooks/useBookingUpdates";
import type { ConsultationHistory, FinalizedReport, VisitView } from "./types";
import { InlineState } from "../../components/ui/InlineState";
import { SButton, SButtonLink } from "../../components/ui/SButton";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { StudioDialog } from "./StudioDialog";
import { VisitDocument } from "./VisitDocument";
import "../../styles/studio.css";

function Details({
  bookingId,
  close,
}: {
  bookingId: string;
  close: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { data, loading, error, reload } = useLoad<VisitView>(
    `/doctor/consultations/${encodeURIComponent(bookingId)}`,
  );
  useBookingUpdates(reload, { bookingId });
  const [showReport, setShowReport] = useState(false);
  const local = (value?: string | null) =>
    value
      ? new Date(`${value}Z`).toLocaleString(i18n.language, {
          timeZone: "UTC",
          dateStyle: "medium",
          timeStyle: "short",
        })
      : t("studio.notRecorded");
  return (
    <StudioDialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
      title={t(showReport ? "doctor.summary" : "studio.details")}
      className={showReport ? "studio-report-dialog" : "consultation-drawer"}
    >
      <SButton
        variant="secondary"
        className="consultation-drawer-close"
        onClick={close}
      >
        {t("common.close")}
      </SButton>
      {loading ? (
        <InlineState type="loading" title={t("common.loading")} />
      ) : error || !data ? (
        <InlineState
          type="error"
          title={t("common.error")}
          action={{ label: t("common.retry"), onClick: () => void reload() }}
        />
      ) : showReport ? (
        <>
          <Report bookingId={bookingId} />
          <SButton variant="secondary" onClick={() => setShowReport(false)}>
            {t("studio.backDetails")}
          </SButton>
        </>
      ) : (
        <div className="consultation-drawer-body">
          <header>
            <h3>
              <IdentityLabel
                name={data.patient?.fullName}
                src={data.patient?.avatarUrl}
                size={28}
              >
                {data.patient?.fullName || "—"}
              </IdentityLabel>
            </h3>
            <span title={bookingId}>{bookingId.slice(0, 8).toUpperCase()}</span>
          </header>
          <dl className="consultation-facts">
            <div>
              <dt>{t("studio.scheduled")}</dt>
              <dd>{local(data.scheduledLocal)}</dd>
            </div>
            <div>
              <dt>{t("studio.resource")}</dt>
              <dd>
                <IdentityLabel
                  name={data.resource.name}
                  src={data.resource.avatarUrl}
                  size={24}
                />
              </dd>
            </div>
            <div>
              <dt>{t("doctor.visitType")}</dt>
              <dd>
                {t(`doctor.visitTypes.${data.booking.type}`, {
                  defaultValue: data.booking.type,
                })}
              </dd>
            </div>
            <div>
              <dt>{t("doctor.status")}</dt>
              <dd>
                <StatusBadge status={data.booking.status} />
              </dd>
            </div>
          </dl>
          <section>
            <h3>{t("studio.timeline")}</h3>
            <dl className="consultation-facts">
              <div>
                <dt>{t("studio.scheduled")}</dt>
                <dd>{local(data.scheduledLocal)}</dd>
              </div>
              <div>
                <dt>{t("studio.checkedIn")}</dt>
                <dd>
                  {data.queueEntry?.enqueuedAt
                    ? new Date(data.queueEntry.enqueuedAt).toLocaleString(
                        i18n.language,
                        { timeZone: data.clinic?.timezone },
                      )
                    : t("studio.notRecorded")}
                </dd>
              </div>
              <div>
                <dt>{t("studio.started")}</dt>
                <dd>{t("studio.notRecorded")}</dd>
              </div>
              <div>
                <dt>{t("studio.visitCompleted")}</dt>
                <dd>
                  {data.timeline?.completedAt
                    ? new Date(data.timeline.completedAt).toLocaleString(
                        i18n.language,
                        { timeZone: data.clinic?.timezone },
                      )
                    : t("studio.notRecorded")}
                </dd>
              </div>
              <div>
                <dt>{t("studio.finalized")}</dt>
                <dd>
                  {data.report?.finalizedAt
                    ? new Date(data.report.finalizedAt).toLocaleString(
                        i18n.language,
                        { timeZone: data.clinic?.timezone },
                      )
                    : t("studio.notRecorded")}
                </dd>
              </div>
            </dl>
          </section>
          <section>
            <h3>{t("studio.report")}</h3>
            <p>
              {t(
                data.report ? "studio.reportAvailable" : "studio.reportMissing",
              )}
            </p>
            {data.report && (
              <SButton onClick={() => setShowReport(true)}>
                {t("studio.viewSummary")}
              </SButton>
            )}
            {(data.canEdit || data.canFinalize) && (
              <SButtonLink
                to={`/doctor/consultations/${encodeURIComponent(bookingId)}`}
              >
                {t("doctor.openConsultation")}
              </SButtonLink>
            )}
          </section>
          <SButtonLink variant="secondary" to="/doctor">
            {t("studio.backWorkspace")}
          </SButtonLink>
        </div>
      )}
    </StudioDialog>
  );
}
function Report({ bookingId }: { bookingId: string }) {
  const { t } = useTranslation();
  const { data, loading, error, reload } = useLoad<FinalizedReport>(
    `/doctor/consultations/${encodeURIComponent(bookingId)}/report`,
  );
  if (loading)
    return <InlineState type="loading" title={t("common.loading")} />;
  if (error || !data)
    return (
      <InlineState
        type="error"
        title={t("common.error")}
        action={{ label: t("common.retry"), onClick: () => void reload() }}
      />
    );
  return (
    <>
      <p className="studio-report-readonly">{t("studio.finalizedHelp")}</p>
      <VisitDocument
        {...data}
        doctor={data.doctor.fullName}
        patient={data.patient?.fullName}
      />
    </>
  );
}
export default function ConsultationsPage() {
  const { t, i18n } = useTranslation();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get("q") || "");
  const desiredParams = useRef(params);
  useEffect(() => {
    desiredParams.current = params;
  }, [params]);
  const [dateOpen, setDateOpen] = useState(false);
  useEffect(() => {
    setSearch(params.get("q") || "");
  }, [params.get("q")]);
  const update = (values: Record<string, string>, clear = false) => {
    const next = clear
      ? new URLSearchParams()
      : new URLSearchParams(desiredParams.current);
    if (Object.keys(values).some((key) => key !== "booking" && key !== "page"))
      next.delete("page");
    for (const [key, value] of Object.entries(values))
      value ? next.set(key, value) : next.delete(key);
    desiredParams.current = next;
    setParams(next);
  };
  const query = new URLSearchParams(params);
  query.delete("booking");
  const { data, loading, error, reload } = useLoad<ConsultationHistory>(
    `/doctor/consultations?${query.toString()}`,
  );
  const selected = params.get("booking");
  useBookingUpdates(reload);
  const months = Array.from({ length: 24 }, (_, index) => {
    const d = new Date();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() - index);
    return {
      value: d.toISOString().slice(0, 7),
      label: d.toLocaleDateString(i18n.language, {
        timeZone: "UTC",
        month: "long",
        year: "numeric",
      }),
    };
  });
  const localDate = (value: string | null) =>
    value
      ? new Date(`${value}Z`).toLocaleDateString(i18n.language, {
          timeZone: "UTC",
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : "—";
  const changePage = (delta: number) =>
    update({ page: String(Math.max(0, (data?.page || 0) + delta)) });
  return (
    <section className="consultations-screen doctor-experience">
      <header className="studio-page-heading">
        <h1>{t("studio.myConsultations")}</h1>
        <p>{t("studio.historySubtitle")}</p>
      </header>
      <div className="consultation-filters">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            update({ q: search.trim() });
          }}
        >
          <label className="consultation-search">
            <span aria-hidden="true">⌕</span>
            <input
              aria-label={t("studio.search")}
              placeholder={t("studio.search")}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <button type="submit">{t("common.search")}</button>
          </label>
        </form>
        <Popover.Root open={dateOpen} onOpenChange={setDateOpen}>
          <Popover.Trigger asChild>
            <SButton variant="secondary" aria-label={t("studio.dateFilter")}>
              {params.get("month")
                ? new Date(
                    `${params.get("month")}-01T00:00:00Z`,
                  ).toLocaleDateString(i18n.language, {
                    timeZone: "UTC",
                    month: "short",
                    year: "numeric",
                  })
                : t("studio.anyDate")}
            </SButton>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              className="doctor-theme consultation-date-menu"
              sideOffset={6}
              collisionPadding={12}
              dir={i18n.dir()}
              aria-label={t("studio.dateFilter")}
            >
              <button
                type="button"
                onClick={() => {
                  update({ month: "" });
                  setDateOpen(false);
                }}
              >
                {t("studio.anyDate")}
              </button>
              {months.slice(0, 6).map((month) => (
                <button
                  type="button"
                  key={month.value}
                  onClick={() => {
                    update({ month: month.value });
                    setDateOpen(false);
                  }}
                >
                  {month.label}
                </button>
              ))}
              <label>
                {t("studio.dateFilter")}
                <input
                  type="month"
                  value={params.get("month") || ""}
                  onChange={(event) => {
                    update({ month: event.target.value });
                    setDateOpen(false);
                  }}
                />
              </label>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
        <select
          aria-label={t("studio.reportFilter")}
          value={params.get("report") || "all"}
          onChange={(event) =>
            update({
              report: event.target.value === "all" ? "" : event.target.value,
            })
          }
        >
          <option value="all">{t("studio.anyReport")}</option>
          <option value="finalized">{t("studio.finalized")}</option>
          <option value="missing">{t("studio.notAvailable")}</option>
        </select>
        <SButton
          variant="secondary"
          onClick={() => {
            setSearch("");
            update({}, true);
          }}
        >
          {t("studio.clearFilters")}
        </SButton>
        <div
          className="consultation-scope"
          role="group"
          aria-label={t("studio.history")}
        >
          <SButton
            variant={
              (params.get("scope") || "completed") === "completed"
                ? "primary"
                : "secondary"
            }
            aria-pressed={params.get("scope") !== "all"}
            onClick={() => update({ scope: "" })}
          >
            {t("studio.completed")}
          </SButton>
          <SButton
            variant={params.get("scope") === "all" ? "primary" : "secondary"}
            aria-pressed={params.get("scope") === "all"}
            onClick={() => update({ scope: "all" })}
          >
            {t("studio.allConsultations")}
          </SButton>
          <span>{data?.doctor?.fullName}</span>
        </div>
      </div>
      <section className="consultation-history">
        <header>
          <h2>{t("studio.history")}</h2>
          <span>{t("studio.scheduledTimes")}</span>
        </header>
        <div className="consultation-table-scroll" aria-busy={loading}>
          {error ? (
            <InlineState
              type="error"
              title={t("common.error")}
              action={{
                label: t("common.retry"),
                onClick: () => void reload(),
              }}
            />
          ) : loading ? (
            <InlineState type="loading" title={t("common.loading")} />
          ) : (
            <table>
              <thead>
                <tr>
                  <th
                    aria-sort={
                      params.get("order") === "asc" ? "ascending" : "descending"
                    }
                  >
                    <button
                      type="button"
                      onClick={() =>
                        update({
                          order: params.get("order") === "asc" ? "" : "asc",
                        })
                      }
                    >
                      {t("studio.consultationDate")}{" "}
                      {params.get("order") === "asc" ? "↑" : "↓"}
                    </button>
                  </th>
                  <th>{t("doctor.patient")}</th>
                  <th>{t("studio.resource")}</th>
                  <th>{t("doctor.visitType")}</th>
                  <th>{t("doctor.status")}</th>
                  <th>{t("studio.report")}</th>
                  <th>{t("doctor.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {!data?.items.length ? (
                  <tr>
                    <td colSpan={7} className="consultation-empty">
                      <EmptyState
                        density="compact"
                        title={t(query.size ? "studio.noResults" : "studio.noConsultations")}
                        action={query.size ? {
                          label: t("studio.clearFilters"),
                          onClick: () => { setSearch(""); update({}, true); },
                        } : undefined}
                      />
                    </td>
                  </tr>
                ) : (
                  data.items.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <strong>{localDate(row.scheduledLocal)}</strong>
                        <small>
                          {row.scheduledLocal?.slice(11, 16)}
                          {row.scheduledEndLocal
                            ? `–${row.scheduledEndLocal.slice(11, 16)}`
                            : ""}
                        </small>
                      </td>
                      <td>
                        <strong>
                          <IdentityLabel
                            name={row.patient?.fullName}
                            src={row.patient?.avatarUrl}
                            size={28}
                          >
                            {row.patient?.fullName || "—"}
                          </IdentityLabel>
                        </strong>
                        <small title={row.id}>
                          {row.id.slice(0, 8).toUpperCase()}
                        </small>
                      </td>
                      <td>
                        <IdentityLabel
                          name={row.resource.name}
                          src={row.resource.avatarUrl}
                          size={28}
                          type={row.type === "machine" ? "MACHINE" : "DOCTOR"}
                        />
                      </td>
                      <td>
                        {t(`doctor.visitTypes.${row.type}`, {
                          defaultValue: row.type,
                        })}
                      </td>
                      <td>
                        <StatusBadge status={row.status} />
                      </td>
                      <td
                        className={
                          row.report ? "consultation-report-ready" : ""
                        }
                      >
                        {t(
                          row.report
                            ? "studio.finalized"
                            : "studio.notAvailable",
                        )}
                      </td>
                      <td>
                        <SButton
                          variant="secondary"
                          onClick={() => update({ booking: row.id })}
                        >
                          {t("studio.viewDetails")}
                        </SButton>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
        <footer>
          <span>{t("studio.selectVisit")}</span>
          {((data?.page || 0) > 0 || data?.hasMore) && (
            <div>
              <SButton
                variant="secondary"
                disabled={!data?.page || loading}
                onClick={() => changePage(-1)}
              >
                {t("studio.previous")}
              </SButton>
              <SButton
                variant="secondary"
                disabled={!data?.hasMore || loading}
                onClick={() => changePage(1)}
              >
                {t("studio.next")}
              </SButton>
            </div>
          )}
        </footer>
      </section>
      {selected && (
        <Details
          key={selected}
          bookingId={selected}
          close={() => update({ booking: "" })}
        />
      )}
    </section>
  );
}

