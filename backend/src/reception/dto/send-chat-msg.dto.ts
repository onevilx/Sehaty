import { Transform } from 'class-transformer';
import type { TransformFnParams } from 'class-transformer';
import { IsIn, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class SendChatMessageDto {
  @IsUUID()
  bookingId: string;

  @IsString()
  @Transform((params: TransformFnParams) => {
    const value: unknown = params.value;
    return typeof value === 'string' ? value.trim() : value;
  })
  @MinLength(1)
  text: string;

  @IsOptional()
  @IsIn(['text', 'doc_request', 'system'])
  kind?: 'text' | 'doc_request' | 'system';
}
