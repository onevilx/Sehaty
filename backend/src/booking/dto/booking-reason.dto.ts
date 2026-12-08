import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export const MAX_BOOKING_REASON_LENGTH = 1000;

export class BookingReasonDto {
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: MAX_BOOKING_REASON_LENGTH,
    description:
      'Patient-provided reason for the appointment; blank or null clears it.',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(MAX_BOOKING_REASON_LENGTH)
  reason?: string | null;
}
