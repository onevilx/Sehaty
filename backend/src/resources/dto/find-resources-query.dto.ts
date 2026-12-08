import { Type } from 'class-transformer';
import { ResourceStatus, ResourceType } from '@prisma/client';
import { IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export enum ResourceSortField {
  NAME = 'name',
  AVG_SERVICE_MIN = 'avgServiceMin',
}

export class FindResourcesQueryDto {
  @IsOptional()
  @IsEnum(ResourceType)
  type?: ResourceType;

  @IsOptional()
  @IsEnum(ResourceStatus)
  status?: ResourceStatus;

  @IsOptional()
  @IsString()
  q?: string;

  @IsOptional()
  @IsEnum(ResourceSortField)
  sort?: ResourceSortField;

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
