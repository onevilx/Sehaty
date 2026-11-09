import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  ReviewDocumentDto,
  DocumentVersionDto,
} from './dto/review-document.dto';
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
import { Prisma } from '@prisma/client';
import { lockPatientBooking } from '../booking/booking-lock';
import { BookingAccessService } from '../booking/booking-access.service';
import { BookingActor } from '../booking/booking-actor';

@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name);
  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_ADAPTER) private readonly storage: StorageAdapter,
    private readonly access: BookingAccessService,
    private readonly events: EventEmitter2,
  ) {}

  async getDocumentPreview(
    bookingId: string,
    docId: string,
    actor: BookingActor,
  ) {
    const key = await this.prisma.$transaction(async (tx) => {
      await this.access.getForStaff(tx, bookingId, actor);
      const doc = await tx.document.findFirst({
        where: { id: docId, bookingId },
      });
      if (!doc) throw new NotFoundException('Document not found');
      if (doc.deleting)
        throw new ConflictException('Document deletion is in progress');
      return doc.fileUrl;
    });
    return {
      url: await this.storage.getSignedUrl(key, DOCUMENT_URL_TTL),
      expiresInSeconds: DOCUMENT_URL_TTL,
    };
  }

  // helpers

  private async assertBookingEditable(
    bookingId: string,
    patientId: string,
    database: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    const booking = await database.booking.findFirst({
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

  //  upload

  async upload(
    bookingId: string,
    patientId: string,
    file: Express.Multer.File | undefined,
    dto: UploadDocumentDto,
  ) {
    await this.assertBookingEditable(bookingId, patientId);

    const { file: validFile, detected } = await this.validateFile(file);
    const ext = detected.ext;
    const key = `bookings/${bookingId}/${randomUUID()}.${ext}`;

    await this.storage.upload(key, validFile.buffer, detected.mime);

    try {
      const url = await this.storage.getSignedUrl(key, DOCUMENT_URL_TTL);
      const document = await this.prisma.$transaction(async (tx) => {
        await lockPatientBooking(tx, bookingId, patientId);
        await this.assertBookingEditable(bookingId, patientId, tx);
        return tx.document.create({
          data: {
            bookingId,
            docType: dto.docType,
            fileUrl: key, // stores the object KEY, not a public URL
            fileName: validFile.originalname,
            mimeType: detected.mime,
            status: 'UPLOADED',
          },
        });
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

  private async validateFile(file: Express.Multer.File | undefined) {
    if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
      throw new BadRequestException('A non-empty file is required');
    }
    if (file.buffer.length > MAX_DOCUMENT_SIZE) {
      throw new PayloadTooLargeException('File exceeds 10 MiB limit');
    }
    const detected = await detectDocumentType(file.buffer, file.mimetype);
    return { file, detected };
  }

  private async correctionForPatient(
    database: Prisma.TransactionClient | PrismaService,
    bookingId: string,
    patientId: string,
    docId: string,
    expectedVersion: number,
  ) {
    const booking = await database.booking.findFirst({
      where: { id: bookingId, patientId },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.status !== 'IN_REVIEW')
      throw new ConflictException(
        'Document correction requires an IN_REVIEW booking',
      );
    const doc = await database.document.findFirst({
      where: { id: docId, bookingId },
    });
    if (!doc) throw new NotFoundException('Document not found');
    if (
      doc.deleting ||
      doc.status !== 'CORRECTION_REQUIRED' ||
      doc.reviewVersion !== expectedVersion
    ) {
      throw new ConflictException(
        'Document changed or replacement was not requested; refresh its current state',
      );
    }
    return doc;
  }

  async reviewDocument(
    bookingId: string,
    docId: string,
    actor: BookingActor,
    dto: ReviewDocumentDto,
  ) {
    if (
      dto.action === 'request_correction' &&
      (!dto.reason || dto.reason.trim().length < 3)
    ) {
      throw new BadRequestException('A correction reason is required');
    }
    const result = await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM bookings WHERE id = ${bookingId} FOR UPDATE`;
      if (!rows.length) throw new NotFoundException('Booking not found');
      const scope = await this.access.getForStaff(tx, bookingId, actor);
      if (!scope.reception) throw new NotFoundException('Booking not found');
      if (scope.booking.status !== 'IN_REVIEW')
        throw new ConflictException(
          'Document review requires an IN_REVIEW booking',
        );
      const doc = await tx.document.findFirst({
        where: { id: docId, bookingId },
      });
      if (!doc) throw new NotFoundException('Document not found');
      if (doc.deleting)
        throw new ConflictException('Document deletion is in progress');
      const status =
        dto.action === 'accept' ? 'APPROVED' : 'CORRECTION_REQUIRED';
      const reason = dto.reason?.trim();
      if (
        doc.reviewVersion === dto.expectedVersion + 1 &&
        doc.status === status &&
        (dto.action === 'accept' || doc.correctionReason === reason)
      ) {
        return {
          document: doc,
          changed: false,
          patientId: scope.booking.patientId,
        };
      }
      if (doc.reviewVersion !== dto.expectedVersion)
        throw new ConflictException(
          'Document version changed; refresh before reviewing',
        );
      if (
        dto.action === 'accept' &&
        !['UPLOADED', 'PENDING_REVIEW'].includes(doc.status)
      ) {
        throw new ConflictException(
          'A requested correction must be replaced before it can be accepted',
        );
      }
      const updated = await tx.document.updateMany({
        where: {
          id: docId,
          bookingId,
          reviewVersion: dto.expectedVersion,
          deleting: false,
        },
        data: {
          status,
          reviewVersion: { increment: 1 },
          reviewedBy: actor.userId,
          reviewedAt: new Date(),
          ...(dto.action === 'request_correction'
            ? { correctionReason: reason }
            : {}),
        },
      });
      if (updated.count !== 1)
        throw new ConflictException('Document version changed');
      const document = await tx.document.findUniqueOrThrow({
        where: { id: docId },
      });
      return { document, changed: true, patientId: scope.booking.patientId };
    });
    if (result.changed)
      await this.emitDocumentEvent(
        dto.action === 'accept'
          ? 'document.accepted'
          : 'document.correction_requested',
        result.patientId,
        bookingId,
        docId,
      );
    return result.document;
  }

  async replaceRequestedDocument(
    bookingId: string,
    patientId: string,
    docId: string,
    file: Express.Multer.File | undefined,
    dto: DocumentVersionDto,
  ) {
    await this.correctionForPatient(
      this.prisma,
      bookingId,
      patientId,
      docId,
      dto.expectedVersion,
    );
    const { file: validFile, detected } = await this.validateFile(file);
    const key = `bookings/${bookingId}/${randomUUID()}.${detected.ext}`;
    let result;
    let url: string;
    try {
      await this.storage.upload(key, validFile.buffer, detected.mime);
      url = await this.storage.getSignedUrl(key, DOCUMENT_URL_TTL);
      result = await this.prisma.$transaction(async (tx) => {
        await lockPatientBooking(tx, bookingId, patientId);
        const previous = await this.correctionForPatient(
          tx,
          bookingId,
          patientId,
          docId,
          dto.expectedVersion,
        );
        const update = await tx.document.updateMany({
          where: {
            id: docId,
            bookingId,
            reviewVersion: dto.expectedVersion,
            status: 'CORRECTION_REQUIRED',
            deleting: false,
          },
          data: {
            fileUrl: key,
            fileName: validFile.originalname,
            mimeType: detected.mime,
            status: 'PENDING_REVIEW',
            reviewVersion: { increment: 1 },
          },
        });
        if (update.count !== 1)
          throw new ConflictException('Document version changed');
        return {
          document: await tx.document.findUniqueOrThrow({
            where: { id: docId },
          }),
          previousKey: previous.fileUrl,
        };
      });
    } catch (error) {
      await this.storage
        .delete(key)
        .catch(() =>
          this.logger.error(
            'Replacement upload cleanup failed; private object requires cleanup',
          ),
        );
      throw error;
    }
    // The previous object is removed only after metadata points to committed new bytes.
    // Cleanup failure cannot turn a committed replacement into an apparent failure.
    await this.storage
      .delete(result.previousKey)
      .catch(() =>
        this.logger.error(
          `Previous private file cleanup failed for document ${docId}`,
        ),
      );
    await this.emitDocumentEvent(
      'document.replaced',
      patientId,
      bookingId,
      docId,
    );
    return { ...result.document, url, expiresInSeconds: DOCUMENT_URL_TTL };
  }

  private async emitDocumentEvent(
    name: string,
    patientId: string,
    bookingId: string,
    documentId: string,
  ) {
    try {
      await this.events.emitAsync(name, {
        user_id: patientId,
        booking_id: bookingId,
        document_id: documentId,
      });
    } catch {
      this.logger.error(
        `Document committed but event delivery failed: ${name}, ${documentId}`,
      );
    }
  }

  // list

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

  // signed URL
  async getSignedUrl(bookingId: string, patientId: string, docId: string) {
    const booking = await this.prisma.booking.findFirst({
      where: { id: bookingId, patientId },
    });
    if (!booking) throw new NotFoundException('Booking not found');

    const doc = await this.assertDocumentOwner(docId, bookingId);
    if (doc.deleting)
      throw new ConflictException('Document deletion is in progress');
    const url = await this.storage.getSignedUrl(doc.fileUrl, DOCUMENT_URL_TTL);
    return { url, expiresInSeconds: DOCUMENT_URL_TTL };
  }

  // delete

  async delete(bookingId: string, patientId: string, docId: string) {
    // Reserve deletion under the same row lock as Submit. Network work is outside SQL.
    const doc = await this.prisma.$transaction(async (tx) => {
      await lockPatientBooking(tx, bookingId, patientId);
      const owned = await tx.document.findFirst({
        where: { id: docId, bookingId },
      });
      if (!owned) throw new NotFoundException('Document not found');
      // A pending operation may be resumed even if Submit subsequently succeeded
      // using other documents. Starting a NEW deletion still requires DRAFT.
      if (!owned.deleting)
        await this.assertBookingEditable(bookingId, patientId, tx);
      await tx.document.update({
        where: { id: docId },
        data: { deleting: true },
      });
      return owned;
    });
    // On error keep the pending marker: a network timeout can occur AFTER bytes
    // were deleted. It must not become eligible for Submit again. Retrying is
    // safe because MinIO object removal and final metadata removal are idempotent.
    await this.storage.delete(doc.fileUrl);
    await this.prisma.$transaction(async (tx) => {
      await lockPatientBooking(tx, bookingId, patientId);
      await tx.document.deleteMany({
        where: { id: docId, bookingId, deleting: true },
      });
    });
  }
}
