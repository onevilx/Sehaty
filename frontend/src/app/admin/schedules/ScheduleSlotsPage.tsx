import { EmptyState } from "../../../components/ui/EmptyState";
import { useAuth } from "../../../auth/AuthContext";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBeforeUnload, useBlocker, useSearchParams } from "react-router";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { useTranslation } from "react-i18next";
import { useAdminClinic } from "../../../components/layout/AdminLayout";
import { InlineState } from "../../../components/ui/InlineState";
import { SButton, SButtonLink } from "../../../components/ui/SButton";
import { RefreshButton } from "../../../components/ui/RefreshButton";
import { StatusBadge } from "../../../components/ui/StatusBadge";
import { useAuthenticatedRequest } from "../../../api/useAuthenticatedRequest";
import { useLoad } from "../../../hooks/useLoad";
import type {
  Clinic,
  ClinicMember,
  ResourceList,
} from "../shared/clinic.types";
import type {
  CalendarInterval,
  Schedule,
  SlotStatus,
} from "./schedule-slots.types";
import {
  addDays,
  clockTime,
  formatCalendar,
  minuteOf,
  resolveWeek,
  slotIntervals,
} from "./schedule-slots-calendar";
import { projectWeek } from "./schedule-slots-projection";
import { useScheduleSlots } from "./useScheduleSlots";
import { ResourcePicker } from "./ResourcePicker";
import { ResourceWeekGrid } from "./ResourceWeekGrid";
import {
  DurationEditor,
  requestMessage,
  ScheduleEditor,
} from "./ScheduleEditor";
import { ScheduleSlotsIcon } from "./ScheduleSlotsIcon";
import "../../../styles/admin-schedule-slots.css";

type Editor =
  { kind: "duration" } | { kind: "schedule"; day: number; schedule?: Schedule };

export default function ScheduleSlotsPage() {
  const { t } = useTranslation();
  const clinic = useAdminClinic();
  if (!clinic.data)
    return (
      <InlineState
        type={clinic.error ? "error" : "loading"}
        title={t(clinic.error ? "scheduleSlots.loadFailed" : "common.loading")}
        message={clinic.error ? t("scheduleSlots.clinicRequired") : ""}
        action={
          clinic.error
            ? { label: t("common.retry"), onClick: () => void clinic.reload() }
            : undefined
        }
      />
    );
  return <ScheduleSlots clinic={clinic.data} />;
}

function ScheduleSlots({ clinic }: { clinic: Clinic }) {
  const { hasPermission } = useAuth();
  const canUpdateResource = hasPermission("update", "resource");
  const canCreateSchedule = hasPermission("create", "schedule");
  const canUpdateSchedule = hasPermission("update", "schedule");
  const canDeleteSchedule = hasPermission("delete", "schedule");
  const { t, i18n } = useTranslation();
  const request = useAuthenticatedRequest();
  const [params, setParams] = useSearchParams();
  const resourceId = params.get("resourceId") ?? "";
  const rawWeek = params.get("weekStart") ?? "";
  const weekStart = resolveWeek(rawWeek, clinic.timezone);
  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart],
  );
  const week = useScheduleSlots(resourceId, weekStart, clinic.id);
  const members = useLoad<ClinicMember[]>("/clinic/members");
  const [discovery, setDiscovery] = useState<"loading" | "empty" | "error">(
    "loading",
  );
  const [discoveryRetry, setDiscoveryRetry] = useState(0);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [editorDirty, setEditorDirty] = useState(false);
  const [pendingEditor, setPendingEditor] = useState<Editor | null>(null);
  const [preview, setPreview] = useState(false);
  const [generationError, setGenerationError] = useState("");
  const [selected, setSelected] = useState<CalendarInterval | null>(null);
  const selectedOrigin = useRef<HTMLElement | null>(null);
  const [now, setNow] = useState(() => new Date());
  const contextKey = `${resourceId}:${weekStart}`;
  const [viewKey, setViewKey] = useState(contextKey);

  // Reset transient state synchronously with a new URL, before it can label old data.
  if (viewKey !== contextKey) {
    setViewKey(contextKey);
    setEditor(null);
    setEditorDirty(false);
    setPendingEditor(null);
    setPreview(false);
    setSelected(null);
    setGenerationError("");
  }

  useEffect(() => {
    if (rawWeek === weekStart) return;
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.set("weekStart", weekStart);
        return next;
      },
      { replace: true },
    );
  }, [rawWeek, weekStart, setParams]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (resourceId) return;
    const abort = new AbortController();
    setDiscovery("loading");
    void (async () => {
      let page = 1;
      while (!abort.signal.aborted) {
        const response = await request<ResourceList>(
          `/resources?sort=name&page=${page}&pageSize=100`,
          { signal: abort.signal },
        );
        const resource = response.items.find(
          (r) => r.clinicId === clinic.id && r.status !== "RETIRED",
        );
        if (abort.signal.aborted) return;
        if (resource) {
          setParams(
            (previous) => {
              const next = new URLSearchParams(previous);
              next.set("resourceId", resource.id);
              return next;
            },
            { replace: true },
          );
          return;
        }
        if (page * response.pageSize >= response.total) {
          setDiscovery("empty");
          return;
        }
        page++;
      }
    })().catch(() => {
      if (!abort.signal.aborted) setDiscovery("error");
    });
    return () => abort.abort();
  }, [resourceId, clinic.id, request, setParams, discoveryRetry]);

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      Boolean(editorDirty || week.busy) &&
      currentLocation.pathname + currentLocation.search !==
        nextLocation.pathname + nextLocation.search,
  );
  useBeforeUnload(
    useCallback(
      (event: BeforeUnloadEvent) => {
        if (editorDirty || week.busy) {
          event.preventDefault();
          event.returnValue = "";
        }
      },
      [editorDirty, week.busy],
    ),
  );

  const closeEditor = () => {
    setEditor(null);
    setEditorDirty(false);
  };
  function openEditor(next: Editor) {
    if (
      next.kind === "duration"
        ? !canUpdateResource
        : next.schedule
          ? !canUpdateSchedule && !canDeleteSchedule
          : !canCreateSchedule
    )
      return;
    if (editorDirty) {
      setPendingEditor(next);
      return;
    }
    setEditor(next);
    setEditorDirty(false);
    setPreview(false);
    setSelected(null);
  }
  function updateUrl(key: string, value: string) {
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set(key, value);
      return next;
    });
  }
  function stepWeek(direction: number) {
    try {
      updateUrl("weekStart", addDays(weekStart, direction * 7));
    } catch {
      /* Calendar boundary: the navigation control is disabled below. */
    }
  }
  const canStep = (direction: number) => {
    try {
      addDays(weekStart, direction * 7 + 6);
      addDays(weekStart, direction * 7);
      return true;
    } catch {
      return false;
    }
  };

  const data = week.data;
  const persisted = useMemo(
    () => (data ? slotIntervals(data.slots, days, clinic.timezone) : []),
    [data, days, clinic.timezone],
  );
  const proposals = useMemo(
    () =>
      preview && data
        ? projectWeek(
            days,
            data.schedules,
            data.resource.avgServiceMin,
            persisted,
            clinic.timezone,
            now,
          )
        : [],
    [preview, data, days, persisted, clinic.timezone, now],
  );
  const selection = selected
    ? ([...persisted, ...proposals].find(
        (interval) => interval.id === selected.id,
      ) ?? null)
    : null;
  const stale =
    data &&
    persisted.some((interval) => {
      if (
        interval.status !== "AVAILABLE" ||
        !interval.slot ||
        new Date(interval.slot.startAt) <= now
      )
        return false;
      const dayOfWeek = days.indexOf(interval.date) + 1;
      return !data.schedules.some(
        (rule) =>
          rule.dayOfWeek === dayOfWeek &&
          interval.startMinute >= minuteOf(rule.startTime) &&
          interval.endMinute <= minuteOf(rule.endTime) &&
          interval.endMinute - interval.startMinute ===
            data.resource.avgServiceMin &&
          (interval.startMinute - minuteOf(rule.startTime)) %
            data.resource.avgServiceMin ===
            0,
      );
    });
  const working = Boolean(week.busy);
  const controlsDisabled = working || week.loading;
  const canGenerate =
    hasPermission("update", "slot") &&
    data?.resource.status === "ONLINE" &&
    !editor &&
    !week.loading &&
    !week.error &&
    !working;
  const assigned = data?.resource.userId
    ? members.data?.find((member) => member.user.id === data.resource.userId)
        ?.user.fullName
    : null;
  const formatter = new Intl.NumberFormat(i18n.language);
  const number = (value: number) => formatter.format(value);
  const weekLabel = `${formatCalendar(weekStart, i18n.language, { day: "numeric", month: "short" })} – ${formatCalendar(days[6], i18n.language, { day: "numeric", month: "long", year: "numeric" })}`;
  const statuses: SlotStatus[] = ["AVAILABLE", "BOOKED", "HELD", "BLOCKED"];
  const counts = data
    ? [
        data.slots.length,
        ...statuses.map(
          (status) =>
            data.slots.filter((slot) => slot.status === status).length,
        ),
      ]
    : [];

  return (
    <section
      className="admin-schedule-slots"
      aria-label={t("scheduleSlots.title")}
    >
      <header className="wb-heading">
        <div>
          <h1>{t("scheduleSlots.title")}</h1>
          <p>{t("scheduleSlots.subtitle")}</p>
        </div>
        {params.get("returnTo")?.startsWith("/admin/resources?") && (
          <SButtonLink variant="secondary" to={params.get("returnTo")!}>
            {t("adminNav.catalog")}
          </SButtonLink>
        )}
      </header>

      {!resourceId ? (
        <div className="wb-no-resource">
          <ResourcePicker
            clinicId={clinic.id}
            resourceId=""
            onSelect={(id) => updateUrl("resourceId", id)}
          />
          <InlineState
            type={
              discovery === "loading"
                ? "loading"
                : discovery === "error"
                  ? "error"
                  : "empty"
            }
            title={t(
              discovery === "loading"
                ? "common.loading"
                : discovery === "error"
                  ? "scheduleSlots.loadFailed"
                  : "scheduleSlots.noResources",
            )}
            message={
              discovery === "empty" ? t("scheduleSlots.noResourcesHint") : ""
            }
            action={
              discovery === "error"
                ? {
                    label: t("common.retry"),
                    onClick: () => setDiscoveryRetry((v) => v + 1),
                  }
                : undefined
            }
          />
        </div>
      ) : !data ? (
        <>
          <ResourcePicker
            clinicId={clinic.id}
            resourceId={resourceId}
            onSelect={(id) => updateUrl("resourceId", id)}
          />
          <InlineState
            type={week.error ? "error" : "loading"}
            title={t(
              week.error ? "scheduleSlots.loadFailed" : "common.loading",
            )}
            message={week.error ? t("scheduleSlots.resourceUnavailable") : ""}
            action={
              week.error
                ? {
                    label: t("common.retry"),
                    onClick: () => void week.reload(),
                  }
                : undefined
            }
          />
        </>
      ) : (
        <>
          <div className="wb-resource-strip">
            <div className="wb-resource-identity">
              <span className="wb-resource-avatar" aria-hidden="true">
                <ScheduleSlotsIcon
                  name={data.resource.type === "DOCTOR" ? "doctor" : "machine"}
                />
              </span>
              <div className="wb-resource-description">
                <strong>{data.resource.name}</strong>
                <div className="wb-resource-meta">
                  <span>
                    {t(`scheduleSlots.${data.resource.type.toLowerCase()}`)}
                  </span>
                  <span
                    className={`wb-resource-state wb-resource-state-${data.resource.status.toLowerCase()}`}
                  >
                    {t(`scheduleSlots.resourceStatus.${data.resource.status}`)}
                  </span>
                  {data.resource.type === "DOCTOR" && (
                    <span className="wb-assigned">
                      {t("scheduleSlots.assigned")} ·{" "}
                      {assigned ??
                        t(
                          members.loading
                            ? "common.loading"
                            : data.resource.userId
                              ? "scheduleSlots.assignmentUnavailable"
                              : "scheduleSlots.unassigned",
                        )}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <div className="wb-duration">
              {editor?.kind === "duration" ? (
                <DurationEditor
                  value={data.resource.avgServiceMin}
                  busy={working}
                  onDirty={setEditorDirty}
                  onCancel={closeEditor}
                  onSave={week.saveDuration}
                />
              ) : (
                <>
                  <div className="wb-duration-value">
                    <span>{t("scheduleSlots.duration")}</span>
                    <strong>
                      {number(data.resource.avgServiceMin)}{" "}
                      <small>{t("common.minutes")}</small>
                    </strong>
                  </div>
                  <SButton
                    variant="secondary"
                    disabled={controlsDisabled || !canUpdateResource}
                    onClick={() => openEditor({ kind: "duration" })}
                  >
                    {t("scheduleSlots.edit")}
                  </SButton>
                </>
              )}
            </div>
            <ResourcePicker
              clinicId={clinic.id}
              resourceId={resourceId}
              disabled={controlsDisabled}
              onSelect={(id) => updateUrl("resourceId", id)}
            />
          </div>
          <div className="wb-week-toolbar">
            <div className="wb-week-context">
              <strong>{weekLabel}</strong>
              <span className="wb-timezone">
                {t("scheduleSlots.clinicTime")} · <bdi>{clinic.timezone}</bdi>
              </span>
            </div>
            <div
              className="wb-week-navigation"
              aria-label={t("scheduleSlots.weekNavigation")}
            >
              <button
                type="button"
                className="wb-icon-button wb-week-arrow"
                aria-label={t("scheduleSlots.previousWeek")}
                disabled={working || !canStep(-1)}
                onClick={() => stepWeek(-1)}
              >
                <ScheduleSlotsIcon name="previous" />
              </button>
              <button
                type="button"
                className="wb-icon-button wb-week-arrow"
                aria-label={t("scheduleSlots.nextWeek")}
                disabled={working || !canStep(1)}
                onClick={() => stepWeek(1)}
              >
                <ScheduleSlotsIcon name="next" />
              </button>
            </div>
            <div className="wb-week-actions">
              <RefreshButton
                loading={week.loading || members.loading}
                disabled={working || Boolean(editor)}
                onClick={() => {
                  setPreview(false);
                  setSelected(null);
                  void week.reload();
                  void members.reload();
                }}
              />
              {preview ? (
                <div className="wb-generation-actions">
                  <SButton
                    variant="secondary"
                    disabled={working}
                    onClick={() => {
                      setPreview(false);
                      setSelected(null);
                    }}
                  >
                    {t("scheduleSlots.cancelPreview")}
                  </SButton>
                  <SButton
                    loading={week.busy === "generate"}
                    disabled={!canGenerate}
                    onClick={async () => {
                      setGenerationError("");
                      setSelected(null);
                      try {
                        await week.generate();
                        setPreview(false);
                      } catch (cause) {
                        setPreview(false);
                        setGenerationError(
                          requestMessage(
                            cause,
                            t("scheduleSlots.generateFailed"),
                          ),
                        );
                      }
                    }}
                  >
                    {t("scheduleSlots.confirmGeneration")}
                  </SButton>
                </div>
              ) : (
                <SButton
                  disabled={!canGenerate}
                  onClick={() => {
                    setPreview(true);
                    setSelected(null);
                    setGenerationError("");
                  }}
                >
                  {t("scheduleSlots.generate")}
                </SButton>
              )}
            </div>
          </div>

          <div
            className={`wb-feedback${preview ? " wb-feedback-preview" : ""}`}
            aria-live="polite"
            aria-busy={week.loading || working}
          >
            {selection ? (
              <div className="wb-selected-slot">
                <strong>{t("scheduleSlots.selectedSlot")}</strong>
                <time dateTime={selection.date}>
                  {formatCalendar(selection.date, i18n.language, {
                    weekday: "long",
                    day: "numeric",
                    month: "short",
                  })}
                </time>
                <bdi dir="ltr">
                  {clockTime(selection.startMinute)}–
                  {clockTime(selection.endMinute)}
                </bdi>
                <StatusBadge
                  status={selection.status}
                  label={t(`scheduleSlots.slotStatus.${selection.status}`)}
                />
                <button
                  type="button"
                  className="wb-icon-button"
                  aria-label={t("scheduleSlots.closeDetails")}
                  onClick={() => {
                    setSelected(null);
                    selectedOrigin.current?.focus();
                  }}
                >
                  <ScheduleSlotsIcon name="close" />
                </button>
              </div>
            ) : (
              <div
                className="wb-capacity"
                title={t("scheduleSlots.capacityHint")}
              >
                <strong>{t("scheduleSlots.capacity")}</strong>
                {["total", ...statuses].map((status, index) => (
                  <span
                    key={status}
                    className={`wb-capacity-${status.toLowerCase()}`}
                  >
                    {t(
                      status === "total"
                        ? "scheduleSlots.total"
                        : `scheduleSlots.slotStatus.${status}`,
                    )}{" "}
                    <strong>{week.error ? "—" : number(counts[index])}</strong>
                  </span>
                ))}
              </div>
            )}
            {week.busy === "generate" ? (
              <p role="status">{t("scheduleSlots.generating")}</p>
            ) : preview ? (
              <p>
                {t("scheduleSlots.previewHint")}
                {!proposals.length && ` ${t("scheduleSlots.noProposals")}`}
              </p>
            ) : (
              (week.needsRegeneration || stale) && (
                <p>{t("scheduleSlots.regenerationNeeded")}</p>
              )
            )}
            {preview && !data.schedules.length && (
              <p>{t("scheduleSlots.noRulesWarning")}</p>
            )}
            {editor && <p>{t("scheduleSlots.saveBeforePreview")}</p>}
            {week.loading && <p role="status">{t("common.loading")}</p>}
            {week.error && (
              <p role="alert" className="wb-error">
                {t("scheduleSlots.incomplete")}{" "}
                <button
                  type="button"
                  className="wb-text-button"
                  disabled={working}
                  onClick={() => void week.reload()}
                >
                  {t("common.retry")}
                </button>
              </p>
            )}
            {members.error && data.resource.userId && (
              <p>
                {t("scheduleSlots.assignmentUnavailable")}{" "}
                <button
                  type="button"
                  className="wb-text-button"
                  onClick={() => void members.reload()}
                >
                  {t("common.retry")}
                </button>
              </p>
            )}
            {data.resource.status !== "ONLINE" && (
              <p>{t("scheduleSlots.offlineHint")}</p>
            )}
            {generationError && (
              <p role="alert" className="wb-error">
                {generationError}
              </p>
            )}
            {week.result && !preview && (
              <div className="wb-generation-result" role="status">
                <strong className="wb-generation-title">
                  {t("scheduleSlots.generationReport")}
                </strong>
                <dl>
                  {[
                    "created",
                    "deleted",
                    "kept",
                    "protected",
                    "existing",
                    "conflicts",
                  ].map((key) => (
                    <div key={key}>
                      <dt>{t(`scheduleSlots.metrics.${key}`)}</dt>
                      <dd>{number(week.result![key as "created"])}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          </div>

          <ResourceWeekGrid
            days={days}
            schedules={data.schedules}
            intervals={[...persisted, ...proposals]}
            busy={controlsDisabled || Boolean(week.error)}
            editorDay={editor?.kind === "schedule" ? editor.day : undefined}
            editor={
              editor?.kind === "schedule" ? (
                <ScheduleEditor
                  key={`${editor.day}:${editor.schedule?.id ?? "new"}`}
                  day={editor.day}
                  schedule={editor.schedule}
                  busy={working}
                  onDirty={setEditorDirty}
                  onCancel={closeEditor}
                  onSave={week.saveSchedule}
                  onRemove={week.removeSchedule}
                />
              ) : undefined
            }
            onEdit={(day, schedule) =>
              openEditor({ kind: "schedule", day, schedule })
            }
            selectedId={selected?.id}
            onSelect={(interval, origin) => {
              setSelected(interval);
              selectedOrigin.current = origin;
            }}
          />
          {!week.loading && !week.error && !data.slots.length && !preview && (
            <EmptyState density="compact" title={t("scheduleSlots.noSlotsHint")} />
          )}
        </>
      )}

      <AlertDialog.Root
        open={blocker.state === "blocked" || Boolean(pendingEditor)}
        onOpenChange={(open) => {
          if (!open) {
            if (blocker.state === "blocked") blocker.reset();
            setPendingEditor(null);
          }
        }}
      >
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="wb-dialog-overlay" />
          <AlertDialog.Content
            className="doctor-theme wb-discard-dialog"
            dir={i18n.dir()}
          >
            <AlertDialog.Title>
              {t(
                working
                  ? "scheduleSlots.requestInProgress"
                  : "scheduleSlots.discardTitle",
              )}
            </AlertDialog.Title>
            <AlertDialog.Description>
              {t(
                working
                  ? "scheduleSlots.waitForRequest"
                  : "scheduleSlots.discardHint",
              )}
            </AlertDialog.Description>
            <div className="wb-dialog-actions">
              <AlertDialog.Cancel asChild>
                <SButton variant="secondary">
                  {t("scheduleSlots.keepEditing")}
                </SButton>
              </AlertDialog.Cancel>
              {!working && (
                <SButton
                  onClick={() => {
                    closeEditor();
                    setPreview(false);
                    if (blocker.state === "blocked") blocker.proceed();
                    if (pendingEditor) {
                      setEditor(pendingEditor);
                      setPendingEditor(null);
                    }
                  }}
                >
                  {t("scheduleSlots.discard")}
                </SButton>
              )}
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </section>
  );
}
