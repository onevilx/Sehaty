import { useAuth } from "../../../auth/AuthContext";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { SButton } from "../../../components/ui/SButton";
import type { CalendarInterval, Schedule } from "./schedule-slots.types";
import {
  clockTime,
  formatCalendar,
  intervalLanes,
  timelineBounds,
} from "./schedule-slots-calendar";
import { ScheduleSlotsIcon } from "./ScheduleSlotsIcon";

export function ResourceWeekGrid({
  days,
  schedules,
  intervals,
  busy,
  editorDay,
  editor,
  onEdit,
  onSelect,
  selectedId,
}: {
  days: string[];
  schedules: Schedule[];
  intervals: CalendarInterval[];
  busy: boolean;
  editorDay?: number;
  editor?: ReactNode;
  onEdit: (day: number, schedule?: Schedule) => void;
  onSelect: (interval: CalendarInterval, origin: HTMLElement) => void;
  selectedId?: string;
}) {
  const { t, i18n } = useTranslation();
  const { hasPermission } = useAuth();
  const [listView, setListView] = useState(false);
  const bounds = timelineBounds(
    intervals,
    schedules.flatMap((s) => [s.startTime, s.endTime]),
  );
  const scale = 1.9;
  const hours = Array.from(
    { length: (bounds.end - bounds.start) / 60 + 1 },
    (_, i) => bounds.start + i * 60,
  );
  const label = (interval: CalendarInterval) =>
    `${clockTime(interval.startMinute)}–${clockTime(interval.endMinute)} · ${t(`scheduleSlots.slotStatus.${interval.status}`)}`;
  return (
    <>
      <div
        className="wb-grid-viewport"
        role="region"
        aria-label={t("scheduleSlots.calendar")}
        tabIndex={0}
      >
        <div className="wb-grid-canvas">
          <div
            className="wb-week-headers"
            style={{ minHeight: editorDay ? 236 : 138 }}
          >
            {days.map((date, i) => {
              const rules = schedules.filter((s) => s.dayOfWeek === i + 1);
              const day = formatCalendar(date, i18n.language, {
                weekday: "long",
              });
              return (
                <section
                  className="wb-day-controls"
                  key={date}
                  aria-label={`${day} ${date}`}
                >
                  <header>
                    <div>
                      <h2>{day}</h2>
                      <time dateTime={date}>
                        {formatCalendar(date, i18n.language, {
                          day: "numeric",
                          month: "short",
                        })}
                      </time>
                    </div>
                    <button
                      type="button"
                      className="wb-icon-button"
                      disabled={busy || !hasPermission("create", "schedule")}
                      aria-label={t("scheduleSlots.addHoursFor", { day })}
                      onClick={() => onEdit(i + 1)}
                    >
                      <ScheduleSlotsIcon name="add" />
                    </button>
                  </header>
                  <p>{t("scheduleSlots.recurringHours")}</p>
                  {editorDay === i + 1 ? (
                    editor
                  ) : (
                    <div className="wb-rule-list">
                      {!rules.length && (
                        <p className="wb-no-hours">
                          {t("scheduleSlots.noHours")}
                        </p>
                      )}
                      {rules.map((rule) => (
                        <button
                          type="button"
                          className="wb-rule"
                          key={rule.id}
                          disabled={
                            busy ||
                            (!hasPermission("update", "schedule") &&
                              !hasPermission("delete", "schedule"))
                          }
                          aria-label={t("scheduleSlots.editHoursFor", {
                            day,
                            time: `${rule.startTime}–${rule.endTime}`,
                          })}
                          onClick={() => onEdit(i + 1, rule)}
                        >
                          <bdi dir="ltr">
                            {rule.startTime}–{rule.endTime}
                          </bdi>
                          <ScheduleSlotsIcon name="edit" />
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
          {!listView ? (
            <div className="wb-time-columns">
              {days.map((date) => (
                <div
                  className="wb-time-column"
                  key={date}
                  style={{ height: (bounds.end - bounds.start) * scale }}
                >
                  {hours.map((minute) => (
                    <div
                      className="wb-hour"
                      key={minute}
                      style={{ top: (minute - bounds.start) * scale }}
                    >
                      <span dir="ltr">{clockTime(minute)}</span>
                    </div>
                  ))}
                  {intervalLanes(
                    intervals.filter((interval) => interval.date === date),
                  ).map(({ interval, lane, lanes }) => {
                    const height =
                      (interval.endMinute - interval.startMinute) * scale;
                    return (
                      <button
                        type="button"
                        key={interval.id}
                        className={`wb-slot wb-slot-${interval.status.toLowerCase()}${height < 28 ? " wb-slot-dense" : ""}${height < 12 ? " wb-slot-tiny" : ""}`}
                        style={{
                          top: (interval.startMinute - bounds.start) * scale,
                          height: Math.max(1, height - 2),
                          insetInlineStart: `calc(30px + (100% - 34px) * ${lane / lanes})`,
                          width: `calc((100% - 34px) / ${lanes} - 3px)`,
                        }}
                        aria-label={label(interval)}
                        title={label(interval)}
                        aria-pressed={selectedId === interval.id}
                        onClick={(e) => onSelect(interval, e.currentTarget)}
                      >
                        <bdi dir="ltr">
                          {clockTime(interval.startMinute)}–
                          {clockTime(interval.endMinute)}
                        </bdi>
                        <span>
                          {t(`scheduleSlots.slotStatus.${interval.status}`)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          ) : (
            <div className="wb-slot-lists">
              {days.map((date) => (
                <div key={date}>
                  {!intervals.some((i) => i.date === date) && (
                    <p>{t("scheduleSlots.noSlots")}</p>
                  )}
                  {intervals
                    .filter((i) => i.date === date)
                    .sort((a, b) => a.startMinute - b.startMinute)
                    .map((interval) => (
                      <button
                        type="button"
                        key={interval.id}
                        className={`wb-list-slot wb-slot-${interval.status.toLowerCase()}`}
                        aria-pressed={selectedId === interval.id}
                        onClick={(e) => onSelect(interval, e.currentTarget)}
                      >
                        <bdi dir="ltr">
                          {clockTime(interval.startMinute)}–
                          {clockTime(interval.endMinute)}
                        </bdi>
                        <span>
                          {t(`scheduleSlots.slotStatus.${interval.status}`)}
                        </span>
                      </button>
                    ))}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <footer className="wb-calendar-footer">
        <div className="wb-legend" aria-label={t("scheduleSlots.legend")}>
          {["AVAILABLE", "HELD", "BOOKED", "BLOCKED", "PREVIEW"].map(
            (status) => (
              <span key={status}>
                <i className={`wb-slot-${status.toLowerCase()}`} />
                {t(`scheduleSlots.slotStatus.${status}`)}
              </span>
            ),
          )}
        </div>
        <SButton
          variant="ghost"
          onClick={() => setListView(!listView)}
          aria-pressed={listView}
        >
          {t(listView ? "scheduleSlots.weekView" : "scheduleSlots.listView")}
        </SButton>
      </footer>
    </>
  );
}

