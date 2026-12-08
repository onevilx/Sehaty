import { IsDateString, Matches } from 'class-validator';

export class GenerateSlotsDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'weekStart must use YYYY-MM-DD',
  })
  @IsDateString(
    { strict: true },
    { message: 'weekStart must be a valid calendar date' },
  )
  weekStart!: string;
}
