import { IsIn, IsString, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateBookingDto {
  @ApiProperty()
  @IsUUID()
  resourceId!: string;

  // ! : Definite Assignment Assertion => I'm sure resourceId will assigned by value, don't give me error inisialization

  @ApiProperty()
  @IsIn(['consultation', 'machine'])
  type!: string;
}