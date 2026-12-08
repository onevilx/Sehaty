import { IsIn } from 'class-validator';

export class GetRequirementsDto {
  @IsIn(['consultation', 'machine'])
  type!: string;
}
