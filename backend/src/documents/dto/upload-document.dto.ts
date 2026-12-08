import { IsIn } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export const ALLOWED_DOC_TYPES = ['ID', 'REFERRAL'] as const;
export type DocType = (typeof ALLOWED_DOC_TYPES)[number];

export class UploadDocumentDto {
  @ApiProperty({ enum: ALLOWED_DOC_TYPES, description: 'Type of document' })
  @IsIn(ALLOWED_DOC_TYPES)
  docType!: DocType;
}
