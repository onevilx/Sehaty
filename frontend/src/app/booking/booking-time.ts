import type { HoldMetadata } from "./booking-types";

export function addDays(date: string, count: number): string {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + count);
  return value.toISOString().slice(0, 10);
}
export function weekStart(date: string): string {
  return addDays(date, -((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7));
}
export function todayInZone(timezone: string): string {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type: string) =>
    parts.find((item) => item.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}
export function holdDeadline(hold: HoldMetadata): number {
  if (hold.status !== "ACTIVE" || !hold.holdExpiresAt) return 0;
  const duration = Date.parse(hold.holdExpiresAt) - Date.parse(hold.serverNow);
  if (!Number.isFinite(duration)) return 0;
  return performance.now() + Math.max(0, duration);
}

