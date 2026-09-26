import { IsIn, IsOptional, IsString, MinLength } from 'class-validator';

export class ReviewActionDto {
  @IsIn(['approve', 'reject'])
  action: 'approve' | 'reject';

  @IsOptional()
  @IsString()
  @MinLength(3)
  reason?: string;
}