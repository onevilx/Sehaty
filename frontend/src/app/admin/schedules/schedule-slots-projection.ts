import type { CalendarInterval, Schedule } from "./schedule-slots.types";
import { minuteOf, zonedParts } from "./schedule-slots-calendar";

// Display-only candidates, never the payload for generation. The backend owns
// DST validation, booking references, protection and conflict classification.
export function projectWeek(
  days: string[],
  schedules: Schedule[],
  duration: number,
  persisted: CalendarInterval[],
  timezone: string,
  now = new Date(),
): CalendarInterval[] {
  if (!Number.isSafeInteger(duration) || duration < 1) return [];
  const today = zonedParts(now, timezone);
  const seen = new Set(
    persisted.map((i) => `${i.date}:${i.startMinute}:${i.endMinute}`),
  );
  const candidates: CalendarInterval[] = [];
  days.forEach((date, index) => {
    for (const rule of schedules.filter((s) => s.dayOfWeek === index + 1)) {
      const end = minuteOf(rule.endTime);
      for (
        let start = minuteOf(rule.startTime);
        start + duration <= end;
        start += duration
      ) {
        if (date < today.date || (date === today.date && start <= today.minute))
          continue;
        const key = `${date}:${start}:${start + duration}`;
        if (seen.has(key)) continue;
        seen.add(key);
        candidates.push({
          id: `preview:${key}`,
          date,
          startMinute: start,
          endMinute: start + duration,
          status: "PREVIEW",
        });
      }
    }
  });
  return candidates;
}
