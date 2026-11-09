import { IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateBookingDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  resourceId!: string;

  // ! : Definite Assignment Assertion => I'm sure resourceId will assigned by value, don't give me error inisialization

  @ApiProperty()
  @IsIn(['consultation', 'machine'])
  type!: string;
}
