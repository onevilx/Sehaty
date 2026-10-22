import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import {
  DOCUMENT_URL_TTL,
  MAX_DOCUMENT_SIZE,
  STORAGE_ADAPTER,
} from './documents.constants';
import { detectDocumentType } from './file-validation';
import type { StorageAdapter } from './storage/storage.adapter';
import { UploadDocumentDto } from './dto/upload-document.dto';

@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_ADAPTER) private readonly storage: StorageAdapter,
  ) {}

  // ─── helpers ─────────────────────────────────────────────────────────────

  private async assertBookingEditable(bookingId: string, patientId: string) {
    const booking = await this.prisma.booking.findFirst({
      where: { id: bookingId, patientId },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.status !== 'DRAFT') {
      throw new ForbiddenException(
        `Booking is not editable in status "${booking.status}"`,
      );
    }
    return booking;
  }

  private async assertDocumentOwner(docId: string, bookingId: string) {
    const doc = await this.prisma.document.findFirst({
      where: { id: docId, bookingId },
    });
    if (!doc) throw new NotFoundException('Document not found');
    return doc;
  }

  // ─── upload ───────────────────────────────────────────────────────────────

  async upload(
    bookingId: string,
    patientId: string,
    file: Express.Multer.File | undefined,
    dto: UploadDocumentDto,
  ) {
    await this.assertBookingEditable(bookingId, patientId);

    if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
      throw new BadRequestException('A non-empty file is required');
    }
    if (file.buffer.length > MAX_DOCUMENT_SIZE) {
      throw new PayloadTooLargeException('File exceeds 10 MiB limit');
    }
    const detected = await detectDocumentType(file.buffer, file.mimetype);
    const ext = detected.ext;
    const key = `bookings/${bookingId}/${randomUUID()}.${ext}`;

    await this.storage.upload(key, file.buffer, detected.mime);

    try {
      const url = await this.storage.getSignedUrl(key, DOCUMENT_URL_TTL);
      const document = await this.prisma.document.create({
        data: {
          bookingId,
          docType: dto.docType,
          fileUrl: key, // stores the object KEY, not a public URL
          fileName: file.originalname,
          mimeType: detected.mime,
          status: 'UPLOADED',
        },
      });
      return { ...document, url, expiresInSeconds: DOCUMENT_URL_TTL };
    } catch (dbError) {
      // Clean up uploaded bytes if URL creation or the metadata save fails.
      await this.storage.delete(key).catch((cleanupErr: unknown) => {
        console.error(
          `[documents] Orphan cleanup failed for key "${key}":`,
          cleanupErr,
        );
      });
      throw dbError;
    }
  }

  // ─── list ─────────────────────────────────────────────────────────────────

  async listForBooking(bookingId: string, patientId: string) {
    const booking = await this.prisma.booking.findFirst({
      where: { id: bookingId, patientId },
    });
    if (!booking) throw new NotFoundException('Booking not found');

    return this.prisma.document.findMany({
      where: { bookingId },
      orderBy: { createdAt: 'asc' },
    });
  }

  // ─── signed URL ───────────────────────────────────────────────────────────

  async getSignedUrl(bookingId: string, patientId: string, docId: string) {
    const booking = await this.prisma.booking.findFirst({
      where: { id: bookingId, patientId },
    });
    if (!booking) throw new NotFoundException('Booking not found');

    const doc = await this.assertDocumentOwner(docId, bookingId);
    const url = await this.storage.getSignedUrl(doc.fileUrl, DOCUMENT_URL_TTL);
    return { url, expiresInSeconds: DOCUMENT_URL_TTL };
  }

  // ─── delete ───────────────────────────────────────────────────────────────

  async delete(bookingId: string, patientId: string, docId: string) {
    await this.assertBookingEditable(bookingId, patientId);
    const doc = await this.assertDocumentOwner(docId, bookingId);

    // Keep metadata if storage removal fails, so the patient can retry.
    await this.storage.delete(doc.fileUrl);
    await this.prisma.document.delete({ where: { id: docId } });
  }
}
