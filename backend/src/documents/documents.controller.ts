import {
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  Body,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { DocumentsService } from './documents.service';
import { UploadDocumentDto } from './dto/upload-document.dto';
import { MAX_DOCUMENT_SIZE } from './documents.constants';

type AuthenticatedRequest = Request & { user: JwtPayload };

@Controller('booking')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('patient')
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  /**
   * POST /booking/:id/documents
   * Upload a document (multipart/form-data) to a DRAFT booking.
   * Fields: file (the binary), docType ('ID' | 'REFERRAL')
   */
  @Post(':id/documents')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      // Busboy emits "limit" at the threshold; allow exactly 10 MiB through.
      limits: { fileSize: MAX_DOCUMENT_SIZE + 1, files: 1, fields: 1 },
    }),
  )
  upload(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: UploadDocumentDto,
  ) {
    return this.documentsService.upload(id, req.user.sub, file, dto);
  }

  /**
   * GET /booking/:id/documents
   * List all documents attached to a booking.
   */
  @Get(':id/documents')
  list(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.documentsService.listForBooking(id, req.user.sub);
  }

  /**
   * GET /booking/:id/documents/:docId
   * Get a short-lived signed URL to view / download a specific document.
   */
  @Get(':id/documents/:docId')
  getSignedUrl(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('docId', ParseUUIDPipe) docId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.documentsService.getSignedUrl(id, req.user.sub, docId);
  }

  /**
   * DELETE /booking/:id/documents/:docId
   * Delete a document — only allowed while booking is DRAFT.
   */
  @Delete(':id/documents/:docId')
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('docId', ParseUUIDPipe) docId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.documentsService.delete(id, req.user.sub, docId);
  }
}
