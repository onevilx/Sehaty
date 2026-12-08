import { Equals, IsUUID } from 'class-validator';

export class SendCircleRequestDto {
  @IsUUID()
  target_user_id!: string;
}

export class AcceptCircleRequestDto {
  @Equals('accept')
  action!: 'accept';
}
