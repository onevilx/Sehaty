jest.mock('@nestjs/jwt', () => ({ JwtService: class JwtService {} }));
// File signatures are covered separately; these tests exercise HTTP authorization.
jest.mock('../documents/file-validation', () => ({
  detectDocumentType: jest.fn(async () => ({
    ext: 'pdf',
    mime: 'application/pdf',
  })),
}));
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { PermissionsService } from '../auth/permissions.service';
import { PrismaService } from '../prisma/prisma.service';
import { DocumentsController } from '../documents/documents.controller';
import { DocumentsService } from '../documents/documents.service';
import { STORAGE_ADAPTER } from '../documents/documents.constants';
import { detectDocumentType } from '../documents/file-validation';
import { SlotsService } from '../slots/slots.service';
import { BookingFsmService } from '../reception/booking-fsm.service';
import { BookingController } from './booking.controller';
import { BookingService } from './booking.service';
import { BookingHoldsService } from './booking-holds.service';
import { BookingSubmissionService } from './booking-submission.service';
import { BookingStaffService } from './booking-staff.service';
import { BookingLifecycleService } from './booking-lifecycle.service';
import { BookingAccessService } from './booking-access.service';

// Real controllers, guards and business services; persistence is entirely in
// memory. No application database, object storage, migration or seed is used.
describe('Permission revocation preserves booking and document state', () => {
  const bookingId = '11111111-1111-4111-8111-111111111111';
  const documentId = '22222222-2222-4222-8222-222222222222';
  const resourceId = '33333333-3333-4333-8333-333333333333';
  const key = 'bookings/fixture/original.pdf';
  const instant = new Date('2035-01-01T09:00:00Z');
  let app: INestApplication;
  let grants: Set<string>;
  let bookings: any[];
  let documents: any[];
  let slot: { startAt: Date; resourceId: string; status: string };
  let objects: Map<string, Buffer>;
  let delivered: unknown[];

  function seedFixture() {
    bookings = [
      {
        id: bookingId,
        patientId: 'patient',
        resourceId,
        slotId: null,
        type: 'consultation',
        reason: null,
        status: 'DRAFT',
        createdAt: instant,
      },
    ];
    documents = [
      {
        id: documentId,
        bookingId,
        docType: 'ID',
        fileUrl: key,
        fileName: 'original.pdf',
        mimeType: 'application/pdf',
        deleting: false,
        status: 'UPLOADED',
        reviewVersion: 1,
        reviewedBy: null,
        reviewedAt: null,
        correctionReason: null,
        createdAt: instant,
      },
    ];
    slot = {
      startAt: new Date(Date.now() + 3600000),
      resourceId,
      status: 'BOOKED',
    };
    objects = new Map([[key, Buffer.from('original synthetic bytes')]]);
    delivered = [];
  }

  function snapshot() {
    return JSON.stringify({
      bookings,
      documents,
      slot,
      objects: [...objects]
        .map(([name, value]) => [name, value.toString('hex')])
        .sort(),
      delivered,
    });
  }

  const matches = (row: any, where: any) =>
    Object.entries(where).every(([field, value]) => row[field] === value);
  const clone = (value: any) => (value == null ? value : { ...value });
  const prisma = {
    user: { findUnique: jest.fn() },
    resource: { findUnique: jest.fn() },
    clinicMember: { findUnique: jest.fn() },
    booking: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      updateMany: jest.fn(),
    },
    document: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
    },
    slot: { findUnique: jest.fn() },
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
  };
  const storage = {
    upload: jest.fn(),
    delete: jest.fn(),
    getSignedUrl: jest.fn(),
  };
  const events = { emitAsync: jest.fn() };
  const slots = { restoreForBooking: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    jest
      .mocked(detectDocumentType)
      .mockResolvedValue({ ext: 'pdf', mime: 'application/pdf' });
    seedFixture();
    grants = new Set([
      'create:booking',
      'read:booking',
      'update:booking',
      'create:document',
      'read:document',
      'delete:document',
      'update:review',
    ]);
    prisma.user.findUnique.mockImplementation(async ({ where }) => ({
      id: where.id,
      email: 'fixture@sehaty.test',
      userRoles: [
        {
          role: {
            name: where.id,
            rolePermissions: [...grants].map((grant) => {
              const [action, resource] = grant.split(':');
              return { permission: { action, resource } };
            }),
          },
        },
      ],
    }));
    prisma.resource.findUnique.mockResolvedValue({
      id: resourceId,
      type: 'DOCTOR',
      clinicId: 'clinic-fixture',
    });
    prisma.clinicMember.findUnique.mockResolvedValue({
      staffRole: 'RECEPTIONIST',
    });
    prisma.booking.findFirst.mockImplementation(
      async ({ where }) =>
        clone(bookings.find((row) => matches(row, where))) ?? null,
    );
    prisma.booking.findUnique.mockImplementation(
      async ({ where }) =>
        clone(bookings.find((row) => matches(row, where))) ?? null,
    );
    prisma.booking.findUniqueOrThrow.mockImplementation(async ({ where }) => {
      const row = bookings.find((row) => matches(row, where));
      if (!row) throw new Error('Missing fixture booking');
      return clone(row);
    });
    prisma.booking.create.mockImplementation(async ({ data }) => {
      const row = {
        id: '44444444-4444-4444-8444-444444444444',
        createdAt: instant,
        ...data,
      };
      bookings.push(row);
      return clone(row);
    });
    prisma.booking.updateMany.mockImplementation(async ({ where, data }) => {
      const found = bookings.filter((row) => matches(row, where));
      found.forEach((row) => Object.assign(row, data));
      return { count: found.length };
    });
    prisma.document.findFirst.mockImplementation(
      async ({ where }) =>
        clone(documents.find((row) => matches(row, where))) ?? null,
    );
    prisma.document.findUniqueOrThrow.mockImplementation(async ({ where }) =>
      clone(documents.find((row) => matches(row, where))),
    );
    prisma.document.create.mockImplementation(async ({ data }) => {
      const row = {
        id: '55555555-5555-4555-8555-555555555555',
        reviewVersion: 0,
        createdAt: instant,
        ...data,
      };
      documents.push(row);
      return clone(row);
    });
    prisma.document.update.mockImplementation(async ({ where, data }) => {
      const row = documents.find((row) => matches(row, where));
      Object.assign(row, data);
      return clone(row);
    });
    prisma.document.updateMany.mockImplementation(async ({ where, data }) => {
      const found = documents.filter((row) => matches(row, where));
      found.forEach((row) =>
        Object.assign(row, {
          ...data,
          reviewVersion: data.reviewVersion?.increment
            ? row.reviewVersion + data.reviewVersion.increment
            : row.reviewVersion,
        }),
      );
      return { count: found.length };
    });
    prisma.document.deleteMany.mockImplementation(async ({ where }) => {
      const before = documents.length;
      documents = documents.filter((row) => !matches(row, where));
      return { count: before - documents.length };
    });
    prisma.slot.findUnique.mockImplementation(async () => ({ ...slot }));
    prisma.$queryRaw.mockResolvedValue([{ id: bookingId }]);
    prisma.$transaction.mockImplementation(async (operation) =>
      operation(prisma),
    );
    storage.upload.mockImplementation(async (name, bytes) => {
      objects.set(name, Buffer.from(bytes));
      return name;
    });
    storage.delete.mockImplementation(async (name) => {
      objects.delete(name);
    });
    storage.getSignedUrl.mockResolvedValue(
      'https://storage.example.test/synthetic-preview',
    );
    events.emitAsync.mockImplementation(async (...event) => {
      delivered.push(event);
    });
    slots.restoreForBooking.mockImplementation(async () => {
      slot.status = 'AVAILABLE';
      return { slotId: 'slot-fixture', restored: true };
    });
    const module = await Test.createTestingModule({
      controllers: [BookingController, DocumentsController],
      providers: [
        JwtAuthGuard,
        RolesGuard,
        PermissionsService,
        BookingService,
        DocumentsService,
        BookingLifecycleService,
        BookingAccessService,
        BookingFsmService,
        {
          provide: JwtService,
          useValue: {
            verifyAsync: async (role: string) => ({
              sub: role,
              email: 'fixture@sehaty.test',
              roles: [role],
            }),
          },
        },
        { provide: PrismaService, useValue: prisma },
        { provide: STORAGE_ADAPTER, useValue: storage },
        { provide: EventEmitter2, useValue: events },
        { provide: SlotsService, useValue: slots },
        { provide: BookingHoldsService, useValue: {} },
        { provide: BookingSubmissionService, useValue: {} },
        { provide: BookingStaffService, useValue: {} },
      ],
    }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });
  afterEach(async () => app.close());

  const cases = [
    {
      name: 'draft creation',
      permission: 'create:booking',
      method: 'post',
      path: '/booking',
      body: { resourceId, type: 'consultation' },
    },
    {
      name: 'reason update',
      permission: 'update:booking',
      method: 'patch',
      path: `/booking/${bookingId}`,
      body: { reason: 'Synthetic changed reason' },
    },
    {
      name: 'cancellation',
      permission: 'update:booking',
      method: 'post',
      path: `/booking/${bookingId}/cancel`,
      status: 'APPROVED',
      body: { expectedStatus: 'APPROVED' },
    },
    {
      name: 'document upload',
      permission: 'create:document',
      method: 'post',
      path: `/booking/${bookingId}/documents`,
      multipart: true,
    },
    {
      name: 'document replacement',
      permission: 'create:document',
      method: 'put',
      path: `/booking/${bookingId}/documents/${documentId}/replacement`,
      multipart: true,
      status: 'IN_REVIEW',
    },
    {
      name: 'document deletion',
      permission: 'delete:document',
      method: 'delete',
      path: `/booking/${bookingId}/documents/${documentId}`,
    },
    {
      name: 'document review',
      permission: 'update:review',
      method: 'post',
      path: `/booking/${bookingId}/staff/documents/${documentId}/review`,
      status: 'IN_REVIEW',
      role: 'receptionist',
      body: {
        action: 'request_correction',
        reason: 'Synthetic correction request',
        expectedVersion: 1,
      },
    },
  ] as const;

  it.each(cases)(
    'allows $name, then returns 403 without changing persisted fixture state after revocation',
    async (testCase) => {
      const prepare = () => {
        seedFixture();
        if ('status' in testCase) {
          bookings[0].status = testCase.status;
          bookings[0].slotId = 'slot-fixture';
        }
        if (testCase.name === 'document replacement')
          documents[0].status = 'CORRECTION_REQUIRED';
      };
      const send = () => {
        const role = 'role' in testCase ? testCase.role : 'patient';
        const call = request(app.getHttpServer())
          [testCase.method](testCase.path)
          .set('Authorization', `Bearer ${role}`);
        if ('multipart' in testCase) {
          call.field(
            testCase.method === 'put' ? 'expectedVersion' : 'docType',
            testCase.method === 'put' ? '1' : 'ID',
          );
          return call.attach('file', Buffer.from('synthetic file bytes'), {
            filename: 'fixture.pdf',
            contentType: 'application/pdf',
          });
        }
        return 'body' in testCase ? call.send(testCase.body) : call;
      };
      prepare();
      const authorizedBefore = snapshot();
      const authorized = await send();
      expect(authorized.status).toBeGreaterThanOrEqual(200);
      expect(authorized.status).toBeLessThan(300);
      expect(snapshot()).not.toBe(authorizedBefore);

      // Restore only this in-memory fixture so exactly the same valid operation
      // is attempted with the same authenticated identity after grant removal.
      prepare();
      grants.delete(testCase.permission);
      jest.clearAllMocks();
      const before = snapshot();
      await send().expect(403);
      expect(snapshot()).toBe(before);
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(storage.upload).not.toHaveBeenCalled();
      expect(storage.delete).not.toHaveBeenCalled();
      expect(storage.getSignedUrl).not.toHaveBeenCalled();
      expect(events.emitAsync).not.toHaveBeenCalled();
    },
  );
});
