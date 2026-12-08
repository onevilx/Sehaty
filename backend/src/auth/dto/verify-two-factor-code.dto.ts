import { IsString, IsUUID, Matches } from 'class-validator';

export class VerifyTwoFactorCodeDto {
  @IsUUID()
  challenge_id!: string;

  @IsString()
  @Matches(/^\d{6}$/, {
    message: 'code must contain exactly 6 digits',
  })
  code!: string;
}
