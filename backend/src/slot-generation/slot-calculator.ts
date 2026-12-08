
import { BadRequestException } from '@nestjs/common';
import { DateTime, IANAZone } from 'luxon';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

interface WorkingSchedule {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}

export interface CalculatedSlot {
  startAt: Date;
  endAt: Date;
}

function parseCalendarDate(value: string): DateTime {
  const date = DateTime.fromISO(value, { zone: 'UTC' });

  if (
    !DATE_PATTERN.test(value) ||
    !date.isValid ||
    date.toISODate() !== value
  ) {
    throw new BadRequestException(
      'Date must be a valid calendar date using YYYY-MM-DD',
    );
  }
  return date;
}

export function getWeekRange(weekStart: string): {
  from: string;
  to: string;
} {
  const monday = parseCalendarDate(weekStart);

  if (monday.weekday !== 1) {
    throw new BadRequestException('weekStart must be a Monday');
  }

  const sunday = monday.plus({ days: 6 });
  return {
    from: monday.toFormat('yyyy-MM-dd'),
    to: sunday.toFormat('yyyy-MM-dd'),
  };
}

function parseLocalTime(
  date: string,
  time: string,
  timezone: string,
): DateTime {
  parseCalendarDate(date);

  if (!TIME_PATTERN.test(time)) {
    throw new BadRequestException('Time must use HH:mm');
  }

  if (!IANAZone.isValidZone(timezone)) {
    throw new BadRequestException('Invalid clinic timezone');
  }

  const requested = `${date}T${time}`;
  const local = DateTime.fromISO(requested, { zone: timezone });

  if (!local.isValid || local.toFormat("yyyy-MM-dd'T'HH:mm") !== requested) {
    throw new BadRequestException(
      `Local time ${requested} does not exist in ${timezone}`,
    );
  }

  if (local.getPossibleOffsets().length > 1) {
    throw new BadRequestException(
      `Local time ${requested} is ambiguous in ${timezone}`,
    );
  }

  return local;
}

function calculateScheduleSlots(
  date: string,
  schedule: WorkingSchedule,
  avgServiceMin: number,
  timezone: string,
  now: Date,
): CalculatedSlot[] {
  if (!Number.isSafeInteger(avgServiceMin) || avgServiceMin <= 0) {
    throw new BadRequestException(
      'Appointment duration must be a positive integer',
    );
  }

  const nowMillis = now.getTime();

  if (!Number.isFinite(nowMillis)) {
    throw new BadRequestException('Invalid current time');
  }

  let cursor = parseLocalTime(date, schedule.startTime, timezone).toUTC();

  const closing = parseLocalTime(date, schedule.endTime, timezone).toUTC();

  if (schedule.startTime >= schedule.endTime) {
    throw new BadRequestException('Schedule startTime must be before endTime');
  }

  const slots: CalculatedSlot[] = [];

  while (true) {
    const end = cursor.plus({ minutes: avgServiceMin });

    if (end.toMillis() > closing.toMillis()) {
      break;
    }

    if (cursor.toMillis() > nowMillis) {
      slots.push({
        startAt: cursor.toJSDate(),
        endAt: end.toJSDate(),
      });
    }

    cursor = end;
  }

  return slots;
}

export function calculateWeeklySlots(
  weekStart: string,
  schedules: WorkingSchedule[],
  avgServiceMin: number,
  timezone: string,
  now: Date,
): CalculatedSlot[] {
  const range = getWeekRange(weekStart);
  const monday = parseCalendarDate(range.from);

  if (!IANAZone.isValidZone(timezone)) {
    throw new BadRequestException('Invalid clinic timezone');
  }

  if (!Number.isSafeInteger(avgServiceMin) || avgServiceMin <= 0) {
    throw new BadRequestException(
      'Appointment duration must be a positive integer',
    );
  }

  if (!Number.isFinite(now.getTime())) {
    throw new BadRequestException('Invalid current time');
  }

  for (const schedule of schedules) {
    if (
      !Number.isInteger(schedule.dayOfWeek) ||
      schedule.dayOfWeek < 1 ||
      schedule.dayOfWeek > 7
    ) {
      throw new BadRequestException(
        'Schedule dayOfWeek must be between 1 and 7',
      );
    }
  }

  const slots: CalculatedSlot[] = [];

  for (let index = 0; index < 7; index++) {
    const day = monday.plus({ days: index });
    const date = day.toFormat('yyyy-MM-dd');

    for (const schedule of schedules) {
      if (schedule.dayOfWeek !== day.weekday) {
        continue;
      }

      const blockSlots = calculateScheduleSlots(
        date,
        schedule,
        avgServiceMin,
        timezone,
        now,
      );

      slots.push(...blockSlots);
    }
  }

  return slots.sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
}
