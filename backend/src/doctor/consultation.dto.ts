import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { Type } from 'class-transformer';

export class SaveConsultationDto {
  @IsString() @MaxLength(10000) note!: string;
  @IsString() @MaxLength(10000) instructions!: string;
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(10000)
  clinicalReason?: string;
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(10000)
  clinicalHistory?: string;
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(10000)
  clinicalExamination?: string;
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(10000)
  clinicalAssessment?: string;
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(10000)
  clinicalPlan?: string;
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(10000)
  nextSteps?: string;
  @IsOptional() @IsString() @MaxLength(10000) sharedReason?: string | null;
  @IsOptional() @IsInt() @Min(0) version?: number;
}
export class FinalizeConsultationDto {
  @IsInt() @Min(0) version!: number;
}
export class ConsultationHistoryQuery {
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @IsIn(['completed', 'all']) scope?: 'completed' | 'all';
  @IsOptional() @Matches(/^\d{4}-(0[1-9]|1[0-2])$/) month?: string;
  @IsOptional() @IsIn(['all', 'finalized', 'missing']) report?:
    'all' | 'finalized' | 'missing';
  @IsOptional() @IsIn(['asc', 'desc']) order?: 'asc' | 'desc';
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(10000) page?: number;
}
