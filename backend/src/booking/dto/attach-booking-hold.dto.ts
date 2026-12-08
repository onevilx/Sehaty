import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';

export class AttachBookingHoldDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  slotId!: string;

  @IsString()
  @Matches(/^[a-f0-9]{64}$/, {
    message: 'holdToken must be a 64-character hexadecimal token',
  })
  holdToken!: string;
}
