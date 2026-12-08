import {
  IsEnum,
  IsString,
  IsInt,
  Min,
  IsOptional,
  IsNotEmpty,
  IsUUID,
  Max,
  ValidateIf,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { ResourceType, ResourceStatus } from '@prisma/client';
export class CreateResourceDto {
  @IsOptional()
  @IsUUID()
  userId?: string | null;

  @IsString()
  @IsNotEmpty()
  clinicId!: string;

  @IsEnum(ResourceType)
  type!: ResourceType;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsInt()
  @Min(1)
  @Max(2147483647)
  avgServiceMin!: number;

  @ValidateIf((_, value) => value !== undefined)
  @IsEnum(ResourceStatus)
  status?: ResourceStatus;
}
