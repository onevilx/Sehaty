import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsString,
  ValidateIf,
} from 'class-validator';

export class UpdateClinicDto {
  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  name?: string;

  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsString()
  address?: string | null;

  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsString()
  phone?: string | null;

  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsEmail()
  contactEmail?: string | null;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  timezone?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsIn(['en', 'fr', 'ar'])
  defaultLanguage?: string;
}
