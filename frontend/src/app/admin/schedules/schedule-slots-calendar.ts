import type { CalendarInterval, Slot } from "./schedule-slots.types";
import moment from "moment-timezone";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

// Calendar arithmetic uses UTC solely to avoid the viewer's timezone/DST.
// These values are dates, not instants sent to the slot API.
export function calendarDate(value: string): Date | null {
  if (!DATE.test(value)) return null;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
    ? date
    : null;
}

export function addDays(value: string, days: number): string {
  const date = calendarDate(value);
  if (!date) throw new Error("Invalid calendar date");
  date.setUTCDate(date.getUTCDate() + days);
  const result = date.toISOString().slice(0, 10);
  if (!calendarDate(result)) throw new Error("Calendar date out of range");
  return result;
}

export function mondayOf(value: string): string {
  const date = calendarDate(value);
  if (!date) throw new Error("Invalid calendar date");
  return addDays(value, -((date.getUTCDay() + 6) % 7));
}

export function zonedParts(instant: string | number | Date, timezone: string) {
  // Chromium/host ICU can disagree with backend ICU on Morocco's offset.
  // Use bundled IANA rules, not the viewer's installed timezone database.
  if (!moment.tz.zone(timezone)) throw new Error("Invalid clinic timezone");
  const local = moment.tz(instant, timezone);
  if (!local.isValid()) throw new Error("Invalid slot instant");
  return {
    date: local.format("YYYY-MM-DD"),
    minute: local.hour() * 60 + local.minute(),
  };
}

export function resolveWeek(value: string, timezone: string): string {
  try {
    const monday = mondayOf(value);
    addDays(monday, 6);
    return monday;
  } catch {
    return currentMonday(timezone);
  }
}

export function currentMonday(timezone: string, now = new Date()): string {
  return mondayOf(zonedParts(now, timezone).date);
}

export function minuteOf(value: string): number {
  return Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
}

export function clockTime(value: number): string {
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
}

export function formatCalendar(
  value: string,
  language: string,
  options: Intl.DateTimeFormatOptions,
): string {
  return new Intl.DateTimeFormat(language, {
    ...options,
    timeZone: "UTC",
  }).format(calendarDate(value)!);
}

export function slotIntervals(
  slots: Slot[],
  days: string[],
  timezone: string,
): CalendarInterval[] {
  return slots.flatMap((slot) => {
    const start = zonedParts(slot.startAt, timezone);
    const end = zonedParts(slot.endAt, timezone);
    // Split midnight-crossing records for display; keep the original ID for details.
    return days.flatMap((date) => {
      if (date < start.date || date > end.date) return [];
      const startMinute = date === start.date ? start.minute : 0;
      const endMinute = date === end.date ? end.minute : 1440;
      return endMinute > startMinute
        ? [
            {
              id: `${slot.id}:${date}`,
              date,
              startMinute,
              endMinute,
              status: slot.status,
              slot,
            },
          ]
        : [];
    });
  });
}

export function timelineBounds(
  intervals: CalendarInterval[],
  ruleTimes: string[],
) {
  const values = intervals
    .flatMap((i) => [i.startMinute, i.endMinute])
    .concat(ruleTimes.map(minuteOf));
  return {
    start: Math.max(0, Math.floor(Math.min(420, ...values) / 60) * 60),
    end: Math.min(1440, Math.ceil(Math.max(1200, ...values) / 60) * 60),
  };
}

// Interval packing prevents overlapping persisted/preview rows obscuring each other.
export function intervalLanes(intervals: CalendarInterval[]) {
  const sorted = [...intervals].sort(
    (a, b) =>
      a.startMinute - b.startMinute ||
      a.endMinute - b.endMinute ||
      a.id.localeCompare(b.id),
  );
  const result: { interval: CalendarInterval; lane: number; lanes: number }[] =
    [];
  let ends: number[] = [];
  let group: typeof result = [];
  let groupEnd = -1;
  const finish = () => {
    for (const item of group) item.lanes = ends.length;
    group = [];
    ends = [];
  };
  for (const interval of sorted) {
    if (interval.startMinute >= groupEnd) finish();
    let lane = ends.findIndex((end) => end <= interval.startMinute);
    if (lane < 0) lane = ends.length;
    ends[lane] = interval.endMinute;
    const item = { interval, lane, lanes: 1 };
    group.push(item);
    result.push(item);
    groupEnd = Math.max(groupEnd, interval.endMinute);
  }
  finish();
  return result;
}
