import { describe, expect, it } from "vitest";
import {
  addDays,
  calendarDate,
  intervalLanes,
  mondayOf,
  resolveWeek,
  slotIntervals,
  timelineBounds,
  zonedParts,
} from "./schedule-slots-calendar";
import { projectWeek } from "./schedule-slots-projection";
import type { Schedule } from "./schedule-slots.types";

const monday = "2026-11-16";
const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
const rule = (startTime: string, endTime: string, dayOfWeek = 1): Schedule => ({
  id: startTime,
  resourceId: "res-a",
  startTime,
  endTime,
  dayOfWeek,
});

describe("Schedule & Slots calendar and projected intervals", () => {
  it("keeps calendar dates independent of local midnight and validates query dates", () => {
    expect(calendarDate("2026-02-30")).toBeNull();
    expect(mondayOf("2026-11-22")).toBe(monday);
    expect(addDays("2026-12-28", 6)).toBe("2027-01-03");
    expect(() => addDays("9999-12-31", 1)).toThrow();
    expect(resolveWeek("2026-11-18", "Africa/Casablanca")).toBe(monday);
  });

  it("uses timezone data matching backend Casablanca winter and Ramadan rules", () => {
    expect(zonedParts("2026-11-11T09:00:00Z", "Africa/Casablanca")).toEqual({
      date: "2026-11-11",
      minute: 600,
    });
    expect(zonedParts("2026-03-01T09:00:00Z", "Africa/Casablanca")).toEqual({
      date: "2026-03-01",
      minute: 540,
    });
    expect(zonedParts("2026-11-15T23:30:00Z", "Africa/Casablanca").date).toBe(
      monday,
    );
  });

  it("uses complete intervals, all daily rules and no prototype twelve-slot limit", () => {
    const intervals = projectWeek(
      days,
      [rule("07:00", "07:31"), rule("09:00", "09:20"), rule("14:00", "14:15")],
      2,
      [],
      "Africa/Casablanca",
      new Date("2026-11-01T00:00:00Z"),
    );
    expect(intervals).toHaveLength(32);
    expect(intervals[14].endMinute).toBe(450);
    expect(
      projectWeek(days, [rule("09:00", "10:00")], 100, [], "Africa/Casablanca"),
    ).toEqual([]);
  });

  it("does not duplicate persisted cards or change their protected status", () => {
    const persisted = slotIntervals(
      [
        {
          id: "booked",
          resourceId: "res-a",
          startAt: "2026-11-16T08:00:00Z",
          endAt: "2026-11-16T08:20:00Z",
          status: "BOOKED",
        },
      ],
      days,
      "Africa/Casablanca",
    );
    const intervals = projectWeek(
      days,
      [rule("09:00", "10:00")],
      20,
      persisted,
      "Africa/Casablanca",
      new Date("2026-11-01T00:00:00Z"),
    );
    expect(intervals.map((i) => i.startMinute)).toEqual([560, 580]);
    expect(persisted[0].status).toBe("BOOKED");
  });

  it("filters past starts using clinic time and accepts one-minute intervals", () => {
    const intervals = projectWeek(
      days,
      [rule("09:00", "09:05")],
      1,
      [],
      "Africa/Casablanca",
      new Date("2026-11-16T08:02:30Z"),
    );
    expect(intervals.map((i) => i.startMinute)).toEqual([543, 544]);
  });

  it("splits midnight-crossing records and expands the timeline", () => {
    const intervals = slotIntervals(
      [
        {
          id: "overnight",
          resourceId: "res-a",
          startAt: "2026-11-16T22:30:00Z",
          endAt: "2026-11-17T00:30:00Z",
          status: "BLOCKED",
        },
      ],
      days,
      "Africa/Casablanca",
    );
    expect(intervals.map((i) => [i.date, i.startMinute, i.endMinute])).toEqual([
      [monday, 1410, 1440],
      [days[1], 0, 90],
    ]);
    expect(timelineBounds(intervals, ["06:00", "22:00"])).toEqual({
      start: 0,
      end: 1440,
    });
  });

  it("packs overlapping records into readable lanes without moving times", () => {
    const rows = [
      {
        id: "a",
        date: monday,
        startMinute: 540,
        endMinute: 600,
        status: "AVAILABLE" as const,
      },
      {
        id: "b",
        date: monday,
        startMinute: 560,
        endMinute: 580,
        status: "PREVIEW" as const,
      },
      {
        id: "c",
        date: monday,
        startMinute: 600,
        endMinute: 620,
        status: "PREVIEW" as const,
      },
    ];
    expect(intervalLanes(rows).map((i) => [i.lane, i.lanes])).toEqual([
      [0, 2],
      [1, 2],
      [0, 1],
    ]);
  });
});
