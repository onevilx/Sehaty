import { IsIn, IsOptional, IsString, Length } from 'class-validator';

export class ReviewActionDto {
  @IsIn(['approve', 'start_review', 'reject'])
  action: 'approve' | 'start_review' | 'reject';

  @IsOptional()
  @IsString()
  @Length(3, 1000)
  reason?: string;
}
