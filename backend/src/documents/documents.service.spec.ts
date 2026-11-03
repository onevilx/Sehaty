jest.mock('./file-validation', () => ({ detectDocumentType: jest.fn() }));

import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MAX_DOCUMENT_SIZE } from './documents.constants';
import { DocumentsService } from './documents.service';
import { detectDocumentType } from './file-validation';

describe('DocumentsService', () => {
  const prisma = {
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
    booking: { findFirst: jest.fn() },
    document: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      delete: jest.fn(),
      deleteMany: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  };
  const storage = {
    upload: jest.fn(),
    getSignedUrl: jest.fn(),
    delete: jest.fn(),
  };
  const service = new DocumentsService(
    prisma as unknown as PrismaService,
    storage,
  );
  const buffer = Buffer.from('%PDF-1.4\nTest fixture');
  const file = {
    buffer,
    size: buffer.length,
    mimetype: 'application/pdf',
    originalname: 'id.pdf',
  } as Express.Multer.File;
  const document = {
    id: 'document-a',
    bookingId: 'booking-a',
    fileUrl: 'bookings/booking-a/file.pdf',
  };

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.$queryRaw.mockResolvedValue([{ id: 'booking-a' }]);
    prisma.$transaction.mockImplementation(
      (callback: (tx: typeof prisma) => unknown) => callback(prisma),
    );
    prisma.booking.findFirst.mockResolvedValue({
      id: 'booking-a',
      patientId: 'patient-a',
      status: 'DRAFT',
    });
    prisma.document.findFirst.mockResolvedValue(document);
    prisma.document.create.mockResolvedValue(document);
    storage.upload.mockResolvedValue('stored-key');
    storage.delete.mockResolvedValue(undefined);
    storage.getSignedUrl.mockResolvedValue(
      'http://storage.test/signed-preview',
    );
    jest
      .mocked(detectDocumentType)
      .mockResolvedValue({ mime: 'application/pdf', ext: 'pdf' });
  });

  it('rejects another patient before touching storage', async () => {
    prisma.booking.findFirst.mockResolvedValueOnce(null);
    await expect(
      service.upload('booking-a', 'patient-b', file, { docType: 'ID' }),
    ).rejects.toThrow(NotFoundException);
    expect(prisma.booking.findFirst).toHaveBeenCalledWith({
      where: { id: 'booking-a', patientId: 'patient-b' },
    });
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it.each(['SUBMITTED', 'APPROVED', 'CANCELLED'])(
    'rejects editing a %s booking',
    async (status) => {
      prisma.booking.findFirst.mockResolvedValue({ status });
      await expect(
        service.upload('booking-a', 'patient-a', file, { docType: 'ID' }),
      ).rejects.toThrow(ForbiddenException);
      await expect(
        service.delete('booking-a', 'patient-a', 'document-a'),
      ).rejects.toThrow(ForbiddenException);
      expect(storage.upload).not.toHaveBeenCalled();
      expect(storage.delete).not.toHaveBeenCalled();
    },
  );

  it('rejects missing and empty files with 400', async () => {
    await expect(
      service.upload('booking-a', 'patient-a', undefined, { docType: 'ID' }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.upload(
        'booking-a',
        'patient-a',
        { ...file, buffer: Buffer.alloc(0) },
        { docType: 'ID' },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('measures actual buffer size rather than trusting the reported size', async () => {
    await expect(
      service.upload(
        'booking-a',
        'patient-a',
        { ...file, size: 1, buffer: Buffer.alloc(MAX_DOCUMENT_SIZE + 1) },
        { docType: 'ID' },
      ),
    ).rejects.toThrow(PayloadTooLargeException);
    expect(detectDocumentType).not.toHaveBeenCalled();
  });

  it('does not store a rejected file type', async () => {
    jest
      .mocked(detectDocumentType)
      .mockRejectedValueOnce(new UnsupportedMediaTypeException());
    await expect(
      service.upload('booking-a', 'patient-a', file, { docType: 'ID' }),
    ).rejects.toThrow(UnsupportedMediaTypeException);
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('stores a generated key and verified MIME, and returns a temporary preview', async () => {
    const result = await service.upload('booking-a', 'patient-a', file, {
      docType: 'ID',
    });
    const key = storage.upload.mock.calls[0][0];
    expect(key).toMatch(/^bookings\/booking-a\/[a-f0-9-]+\.pdf$/);
    expect(storage.upload).toHaveBeenCalledWith(key, buffer, 'application/pdf');
    expect(prisma.document.create).toHaveBeenCalledWith({
      data: {
        bookingId: 'booking-a',
        docType: 'ID',
        fileUrl: key,
        fileName: 'id.pdf',
        mimeType: 'application/pdf',
        status: 'UPLOADED',
      },
    });
    expect(result).toMatchObject({
      url: 'http://storage.test/signed-preview',
      expiresInSeconds: 300,
    });
  });

  it('removes orphaned bytes if metadata creation fails', async () => {
    const error = new Error('Database unavailable');
    prisma.document.create.mockRejectedValueOnce(error);
    await expect(
      service.upload('booking-a', 'patient-a', file, { docType: 'ID' }),
    ).rejects.toBe(error);
    expect(storage.delete).toHaveBeenCalledWith(
      storage.upload.mock.calls[0][0],
    );
  });

  it('removes uploaded bytes if preview signing fails before saving metadata', async () => {
    storage.getSignedUrl.mockRejectedValueOnce(
      new Error('Signing unavailable'),
    );
    await expect(
      service.upload('booking-a', 'patient-a', file, { docType: 'ID' }),
    ).rejects.toThrow('Signing unavailable');
    expect(prisma.document.create).not.toHaveBeenCalled();
    expect(storage.delete).toHaveBeenCalledWith(
      storage.upload.mock.calls[0][0],
    );
  });

  it('hides documents when the booking is not owned by the caller', async () => {
    prisma.booking.findFirst.mockResolvedValueOnce(null);
    await expect(
      service.listForBooking('booking-a', 'patient-b'),
    ).rejects.toThrow(NotFoundException);
    expect(prisma.document.findMany).not.toHaveBeenCalled();
  });

  it('requires the document to belong to the specified booking', async () => {
    prisma.document.findFirst.mockResolvedValueOnce(null);
    await expect(
      service.getSignedUrl('booking-a', 'patient-a', 'document-b'),
    ).rejects.toThrow(NotFoundException);
    expect(prisma.document.findFirst).toHaveBeenCalledWith({
      where: { id: 'document-b', bookingId: 'booking-a' },
    });
    expect(storage.getSignedUrl).not.toHaveBeenCalled();
  });

  it('retains metadata if storage deletion fails, allowing a retry', async () => {
    storage.delete.mockRejectedValueOnce(new Error('Storage unavailable'));
    await expect(
      service.delete('booking-a', 'patient-a', 'document-a'),
    ).rejects.toThrow('Storage unavailable');
    expect(prisma.document.deleteMany).not.toHaveBeenCalled();
    expect(prisma.document.update).toHaveBeenCalledWith({
      where: { id: 'document-a' },
      data: { deleting: true },
    });
  });

  it('deletes storage before removing metadata', async () => {
    await service.delete('booking-a', 'patient-a', 'document-a');
    expect(storage.delete).toHaveBeenCalledWith(document.fileUrl);
    expect(prisma.document.deleteMany).toHaveBeenCalledWith({
      where: { id: 'document-a', bookingId: 'booking-a', deleting: true },
    });
    expect(storage.delete.mock.invocationCallOrder[0]).toBeLessThan(
      prisma.document.deleteMany.mock.invocationCallOrder[0],
    );
  });
});
