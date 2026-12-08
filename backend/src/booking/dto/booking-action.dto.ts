import { IsIn, IsOptional, IsString, Length } from 'class-validator';

const BOOKING_STATES = [
  'DRAFT',
  'SUBMITTED',
  'IN_REVIEW',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
  'IN_QUEUE',
  'IN_PROGRESS',
  'DONE',
] as const;

export class BookingActionDto {
  @IsIn(['start_review', 'approve', 'reject'])
  action!: 'start_review' | 'approve' | 'reject';

  @IsIn(BOOKING_STATES)
  expectedStatus!: string;

  @IsOptional()
  @IsString()
  @Length(3, 1000)
  reason?: string;
}

export class CancelBookingDto {
  @IsIn(['DRAFT', 'SUBMITTED', 'IN_REVIEW', 'APPROVED', 'CANCELLED'])
  expectedStatus!: string;
}
