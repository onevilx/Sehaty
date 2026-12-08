import type { Resource } from "../shared/clinic.types";

export interface ScheduleInput {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}
export interface Schedule extends ScheduleInput {
  id: string;
  resourceId: string;
}

export type SlotStatus = "AVAILABLE" | "HELD" | "BOOKED" | "BLOCKED";
export interface Slot {
  id: string;
  resourceId: string;
  startAt: string;
  endAt: string;
  status: SlotStatus;
}

export interface GenerationResult {
  resourceId: string;
  weekStart: string;
  weekEnd: string;
  timezone: string;
  created: number;
  deleted: number;
  kept: number;
  protected: number;
  existing: number;
  conflicts: number;
}

export interface WeekSnapshot {
  resource: Resource;
  schedules: Schedule[];
  slots: Slot[];
}

export interface CalendarInterval {
  id: string;
  date: string;
  startMinute: number;
  endMinute: number;
  status: SlotStatus | "PREVIEW";
  slot?: Slot;
}

