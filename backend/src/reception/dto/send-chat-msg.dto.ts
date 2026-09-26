import { IsIn, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class SendChatMessageDto {
  @IsUUID()
  bookingId: string;

  @IsString()
  @MinLength(1)
  text: string;

  @IsOptional()
  @IsIn(['text', 'doc_request', 'system'])
  kind?: 'text' | 'doc_request' | 'system';
}