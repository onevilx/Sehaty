import {
  IsEnum,
  IsString,
  IsInt,
  Min,
  IsOptional,
  IsNotEmpty,
} from 'class-validator';
import { ResourceType, ResourceStatus } from '@prisma/client';
export class CreateResourceDto {
  @IsString()
  @IsNotEmpty()
  clinicId!: string;

  @IsEnum(ResourceType)
  type!: ResourceType;

  @IsString()
  name!: string;

  @IsInt()
  @Min(1)
  avgServiceMin!: number;

  @IsOptional()
  @IsEnum(ResourceStatus)
  status?: ResourceStatus;
}
