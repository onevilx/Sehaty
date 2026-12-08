import { IsString, Matches } from 'class-validator';

export class ReleaseSlotDto {
  @IsString()
  @Matches(/^[a-f0-9]{64}$/, {
    message: 'holdToken must be a 64-character hexadecimal token',
  })
  holdToken!: string;
}