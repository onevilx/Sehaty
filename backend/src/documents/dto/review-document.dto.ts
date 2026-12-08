import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class DocumentVersionDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value,
  )
  @IsInt()
  @Min(0)
  @Max(2147483646)
  expectedVersion!: number;
}

export class ReviewDocumentDto extends DocumentVersionDto {
  @IsIn(['request_correction', 'accept'])
  action!: 'request_correction' | 'accept';

  @ValidateIf(
    (dto: ReviewDocumentDto) =>
      dto.action === 'request_correction' || dto.reason !== undefined,
  )
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  reason?: string;
}
