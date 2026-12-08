import {
  IsString,
  IsNotEmpty,
  IsInt,
  Max,
  Min,
  Matches,
} from 'class-validator';

export const SCHEDULE_TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export class CreateScheduleDto {
  @IsNotEmpty()
  @IsString()
  resourceId!: string;

  @IsInt()
  @Min(1)
  @Max(7)
  dayOfWeek!: number;

  @IsString()
  @Matches(SCHEDULE_TIME_PATTERN, {
    message: 'startTime must use the HH:mm 24-hour format',
  })
  startTime!: string;

  @IsString()
  @Matches(SCHEDULE_TIME_PATTERN, {
    message: 'endTime must use the HH:mm 24-hour format',
  })
  endTime!: string;
}
