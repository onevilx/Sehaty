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
  Put,
  HttpCode,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { DocumentsService } from './documents.service';
import { UploadDocumentDto } from './dto/upload-document.dto';
import {
  ReviewDocumentDto,
  DocumentVersionDto,
} from './dto/review-document.dto';
import { MAX_DOCUMENT_SIZE } from './documents.constants';
import { bookingActor } from '../booking/booking-actor';

type AuthenticatedRequest = Request & { user: JwtPayload };

@Controller('booking')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles('patient')
@RequirePermissions({ action: 'read', resource: 'document' })
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Get(':id/staff/documents/:docId')
  @Roles('receptionist', 'admin', 'doctor')
  @RequirePermissions({ action: 'read', resource: 'document' })
  getStaffPreview(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('docId', ParseUUIDPipe) docId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.documentsService.getDocumentPreview(
      id,
      docId,
      bookingActor(req.user),
    );
  }

  @Post(':id/staff/documents/:docId/review')
  @HttpCode(200)
  @Roles('receptionist', 'admin')
  @RequirePermissions({ action: 'update', resource: 'review' })
  reviewDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('docId', ParseUUIDPipe) docId: string,
    @Req() req: AuthenticatedRequest,
    @Body() dto: ReviewDocumentDto,
  ) {
    return this.documentsService.reviewDocument(
      id,
      docId,
      bookingActor(req.user),
      dto,
    );
  }

  @Put(':id/documents/:docId/replacement')
  // Replacements upload new bytes using the existing seeded patient grant.
  @RequirePermissions({ action: 'create', resource: 'document' })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_DOCUMENT_SIZE + 1, files: 1, fields: 1 },
    }),
  )
  replaceDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('docId', ParseUUIDPipe) docId: string,
    @Req() req: AuthenticatedRequest,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: DocumentVersionDto,
  ) {
    return this.documentsService.replaceRequestedDocument(
      id,
      req.user.sub,
      docId,
      file,
      dto,
    );
  }

  /**
   * POST /booking/:id/documents
   * Upload a document (multipart/form-data) to a DRAFT booking.
   * Fields: file (the binary), docType ('ID' | 'REFERRAL')
   */
  @Post(':id/documents')
  @RequirePermissions({ action: 'create', resource: 'document' })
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
  @RequirePermissions({ action: 'delete', resource: 'document' })
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('docId', ParseUUIDPipe) docId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.documentsService.delete(id, req.user.sub, docId);
  }
}
