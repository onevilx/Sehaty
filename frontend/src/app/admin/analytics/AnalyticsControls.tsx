import { IdentityLabel } from "../../../components/ui/IdentityAvatar";
import { useId, useState, type KeyboardEvent } from "react";
import * as Popover from "@radix-ui/react-popover";
import { addDays, addMonths, endOfMonth, format, startOfMonth } from "date-fns";
import { useTranslation } from "react-i18next";
import { SButton } from "../../../components/ui/SButton";
import { SInput, FormField } from "../../../components/ui/FormField";
import { ShellIcon } from "../../../components/layout/ShellIcon";
import {
  OverviewDialog,
  OverviewIcon,
  overviewDate,
  overviewRange,
  overviewNumber,
} from "../shared/OverviewShared";
import type { OverviewResource, AnalyticsData } from "../shared/overview-types";

export function BookingValues({ data }: { data: AnalyticsData }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const titleId = useId();
  return (
    <Popover.Root modal open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button type="button" className="s-button overview-button">
          {t("adminOverview.viewValues")}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="doctor-theme overview-values-popover"
          dir={i18n.dir()}
          align="end"
          sideOffset={12}
          collisionPadding={16}
          aria-labelledby={titleId}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              setOpen(false);
            }
          }}
        >
          <h2 id={titleId}>{t("adminOverview.bookingValues")}</h2>
          <Popover.Close
            className="overview-dialog-close"
            aria-label={t("common.close")}
          >
            <OverviewIcon name="values-close" />
          </Popover.Close>
          <p>{overviewRange(data.from, data.to, i18n.language)}</p>
          <ul className="overview-values-list">
            {data.series.map((point) => (
              <li key={point.from}>
                <span>
                  {overviewRange(point.from, point.to, i18n.language)}
                </span>
                <strong>
                  {t("adminOverview.bookingCount", {
                    count: point.bookings,
                    formattedCount: overviewNumber(
                      point.bookings,
                      i18n.language,
                    ),
                  })}
                </strong>
              </li>
            ))}
          </ul>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function ResourceFilter({
  resources,
  value,
  onChange,
}: {
  resources: OverviewResource[];
  value: string;
  onChange: (id: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const choices = resources.filter((resource) =>
    resource.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
  );
  const selected = resources.find((resource) => resource.id === value);
  function choose(id: string) {
    onChange(id);
    setOpen(false);
  }
  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setSearch("");
      }}
    >
      <Popover.Trigger asChild>
        <button
          type="button"
          className="overview-button overview-resource-filter"
          aria-label={t("adminOverview.resourceFilter")}
        >
          <span>
            {selected ? (
              <IdentityLabel name={selected.name} src={selected.avatarUrl} type={selected.type} size={24} />
            ) : t("adminOverview.allResources")}
          </span>
          <OverviewIcon name="chevron" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="doctor-theme overview-filter-popup"
          dir={i18n.dir()}
          sideOffset={8}
          collisionPadding={12}
          aria-label={t("adminOverview.resourceFilter")}
        >
          <SInput
            aria-label={t("adminOverview.searchResources")}
            placeholder={t("adminOverview.searchResources")}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <div
            className="overview-filter-options"
            role="group"
            aria-label={t("adminOverview.resourceFilter")}
          >
            <button
              type="button"
              aria-pressed={!value}
              onClick={() => choose("")}
            >
              {t("adminOverview.allResources")}
              {!value && <OverviewIcon name="completed" />}
            </button>
            {choices.map((resource) => (
              <button
                type="button"
                key={resource.id}
                aria-pressed={value === resource.id}
                onClick={() => choose(resource.id)}
              >
                <span>
                  <IdentityLabel
                    name={resource.name}
                    src={resource.avatarUrl}
                    size={24}
                    type={resource.type}
                  />
                </span>
                {value === resource.id && <OverviewIcon name="completed" />}
              </button>
            ))}
            {!choices.length && (
              <p role="status">{t("adminOverview.noMatchingResources")}</p>
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function DateRangeDialog({
  open,
  onOpenChange,
  from,
  to,
  onApply,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  from: string;
  to: string;
  onApply: (from: string, to: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const [start, setStart] = useState(from);
  const [end, setEnd] = useState(to);
  const [month, setMonth] = useState(() =>
    startOfMonth(new Date(`${from}T12:00:00`)),
  );
  const [choosingEnd, setChoosingEnd] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const first = startOfMonth(month);
  const padding = (first.getDay() + 6) % 7;
  const days = Array.from({ length: endOfMonth(month).getDate() }, (_, index) =>
    addDays(first, index),
  );
  const rtl = i18n.dir() === "rtl";
  function pick(day: Date) {
    const value = format(day, "yyyy-MM-dd");
    if (!choosingEnd || value < start) {
      setStart(value);
      setEnd("");
      setChoosingEnd(true);
    } else {
      setEnd(value);
      setChoosingEnd(false);
    }
    setInvalid(false);
  }
  function calendarKey(event: KeyboardEvent<HTMLButtonElement>, day: Date) {
    const offsets: Record<string, number> = {
      ArrowLeft: rtl ? 1 : -1,
      ArrowRight: rtl ? -1 : 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    const offset = offsets[event.key];
    if (offset === undefined) return;
    event.preventDefault();
    const next = addDays(day, offset);
    setMonth(startOfMonth(next));
    requestAnimationFrame(() =>
      document
        .querySelector<HTMLButtonElement>(
          `[data-overview-day="${format(next, "yyyy-MM-dd")}"]`,
        )
        ?.focus(),
    );
  }
  function apply() {
    const a = new Date(`${start}T12:00:00Z`),
      b = new Date(`${end}T12:00:00Z`);
    if (
      !start ||
      !end ||
      !Number.isFinite(a.getTime()) ||
      !Number.isFinite(b.getTime()) ||
      start > end ||
      (b.getTime() - a.getTime()) / 86400000 > 365
    ) {
      setInvalid(true);
      return;
    }
    onApply(start, end);
    onOpenChange(false);
  }
  return (
    <OverviewDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("adminOverview.customDateRange")}
      className="overview-range-dialog"
    >
      <p>{t("adminOverview.dateRangeHelp")}</p>
      <div className="overview-date-inputs">
        <FormField
          label={t("adminOverview.startDate")}
          htmlFor="overview-range-from"
        >
          <span className="overview-native-date">
            <SInput
              id="overview-range-from"
              type="date"
              value={start}
              onChange={(event) => {
                setStart(event.target.value);
                setInvalid(false);
              }}
            />
            <OverviewIcon name="date-input" />
          </span>
        </FormField>
        <FormField
          label={t("adminOverview.endDate")}
          htmlFor="overview-range-to"
        >
          <span className="overview-native-date">
            <SInput
              id="overview-range-to"
              type="date"
              value={end}
              onChange={(event) => {
                setEnd(event.target.value);
                setInvalid(false);
              }}
            />
            <OverviewIcon name="date-input" />
          </span>
        </FormField>
      </div>
      <div className="overview-calendar-heading">
        <button
          type="button"
          aria-label={t("adminOverview.previousMonth")}
          onClick={() => setMonth(addMonths(month, -1))}
        >
          <ShellIcon name="chevron" />
        </button>
        <strong>
          {new Intl.DateTimeFormat(i18n.language, {
            month: "long",
            year: "numeric",
            numberingSystem: i18n.language.startsWith("ar")
              ? "arab"
              : undefined,
          }).format(month)}
        </strong>
        <button
          type="button"
          aria-label={t("adminOverview.nextMonth")}
          onClick={() => setMonth(addMonths(month, 1))}
        >
          <ShellIcon name="chevron" />
        </button>
      </div>
      <div
        className="overview-calendar"
        role="group"
        aria-label={t("adminOverview.selectDates")}
      >
        {Array.from({ length: 7 }, (_, i) => (
          <span className="overview-weekday" key={i}>
            {new Intl.DateTimeFormat(i18n.language, {
              weekday: "narrow",
            }).format(new Date(2026, 10, 2 + i))}
          </span>
        ))}
        {Array.from({ length: padding }, (_, i) => (
          <span key={`padding-${i}`} />
        ))}
        {days.map((day) => {
          const value = format(day, "yyyy-MM-dd");
          const selected = value === start || value === end;
          return (
            <button
              type="button"
              key={value}
              data-overview-day={value}
              aria-label={overviewDate(value, i18n.language, {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
                numberingSystem: i18n.language.startsWith("ar")
                  ? "arab"
                  : undefined,
              })}
              aria-pressed={selected}
              className={`${selected ? "selected" : ""}${start && end && value > start && value < end ? " in-range" : ""}`}
              onClick={() => pick(day)}
              onKeyDown={(event) => calendarKey(event, day)}
            >
              {overviewNumber(day.getDate(), i18n.language)}
            </button>
          );
        })}
      </div>
      {invalid && (
        <p className="overview-validation" role="alert">
          {t("adminOverview.invalidRange")}
        </p>
      )}
      <div className="overview-dialog-actions">
        <SButton
          variant="ghost"
          onClick={() => {
            setStart("");
            setEnd("");
            setChoosingEnd(false);
            setInvalid(false);
          }}
        >
          {t("adminOverview.clearDates")}
        </SButton>
        <span />
        <SButton variant="secondary" onClick={() => onOpenChange(false)}>
          {t("common.cancel")}
        </SButton>
        <SButton onClick={apply}>{t("adminOverview.applyRange")}</SButton>
      </div>
    </OverviewDialog>
  );
}

