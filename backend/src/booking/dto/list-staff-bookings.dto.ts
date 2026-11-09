import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  Max,
  Min,
} from 'class-validator';

// Reception sees submitted cases, not patients' unfinished private drafts.
export const STAFF_BOOKING_STATUSES = [
  'SUBMITTED',
  'IN_REVIEW',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
  'IN_QUEUE',
  'IN_PROGRESS',
  'DONE',
] as const;

export class ListStaffBookingsDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.split(',').map((s) => s.trim()) : value,
  )
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(STAFF_BOOKING_STATUSES.length)
  @IsIn(STAFF_BOOKING_STATUSES, { each: true })
  status?: (typeof STAFF_BOOKING_STATUSES)[number][];

  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize: number = 10;
}
