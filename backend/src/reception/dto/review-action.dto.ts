import { IsIn, IsOptional, IsString, MinLength } from 'class-validator';

export class ReviewActionDto {
  @IsIn(['approve', 'start_review', 'reject'])
  action: 'approve' | 'start_review' | 'reject';

  @IsOptional()
  @IsString()
  @MinLength(3)
  reason?: string;
}