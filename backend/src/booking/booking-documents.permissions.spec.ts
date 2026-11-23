jest.mock('@nestjs/jwt', () => ({ JwtService: class JwtService {} }));
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsService } from '../auth/permissions.service';
import { RolesGuard } from '../auth/guards/roles.guard';
import { PrismaService } from '../prisma/prisma.service';
import { DocumentsController } from '../documents/documents.controller';
import { DocumentsService } from '../documents/documents.service';
import { RequirementsController } from '../documents/requirements.controller';
import { RequirementsService } from '../documents/requirements.service';
import { BookingController } from './booking.controller';
import { BookingService } from './booking.service';
import { BookingHoldsService } from './booking-holds.service';
import { BookingSubmissionService } from './booking-submission.service';
import { BookingStaffService } from './booking-staff.service';
import { BookingLifecycleService } from './booking-lifecycle.service';

describe('Booking and document permission enforcement', () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const doc = '22222222-2222-4222-8222-222222222222';
  const booking = {
    create: jest.fn(),
    updateReason: jest.fn(),
    findMine: jest.fn(),
    findOneForPatient: jest.fn(),
  };
  const holds = { attach: jest.fn(), getForPatient: jest.fn() };
  const submission = { submit: jest.fn() };
  const staff = { getForStaff: jest.fn(), list: jest.fn() };
  const lifecycle = { transition: jest.fn() };
  const documents = {
    upload: jest.fn(),
    listForBooking: jest.fn(),
    getSignedUrl: jest.fn(),
    delete: jest.fn(),
    replaceRequestedDocument: jest.fn(),
    getDocumentPreview: jest.fn(),
    reviewDocument: jest.fn(),
  };
  const requirements = { getRequired: jest.fn() };
  const prisma = {
    user: { findUnique: jest.fn() },
    booking: { findFirst: jest.fn() },
  };
  const operations = [
    booking,
    holds,
    submission,
    staff,
    lifecycle,
    documents,
    requirements,
  ];
  let grants: Set<string>;
  let currentRole: string | undefined;
  let app: INestApplication;

  beforeEach(async () => {
    jest.resetAllMocks();
    currentRole = undefined;
    grants = new Set([
      'create:booking',
      'read:booking',
      'update:booking',
      'create:document',
      'read:document',
      'delete:document',
      'read:review',
      'update:review',
    ]);
    prisma.user.findUnique.mockImplementation(async ({ where }) => ({
      id: where.id,
      email: 'fixture@sehaty.test',
      userRoles: [
        {
          role: {
            name: currentRole ?? where.id,
            rolePermissions: [...grants].map((value) => {
              const [action, resource] = value.split(':');
              return { permission: { action, resource } };
            }),
          },
        },
      ],
    }));
    const module = await Test.createTestingModule({
      controllers: [
        BookingController,
        DocumentsController,
        RequirementsController,
      ],
      providers: [
        JwtAuthGuard,
        RolesGuard,
        PermissionsService,
        {
          provide: JwtService,
          useValue: {
            verifyAsync: async (token: string) => ({
              sub: token,
              email: 'fixture@sehaty.test',
              roles: [token],
            }),
          },
        },
        { provide: PrismaService, useValue: prisma },
        { provide: BookingService, useValue: booking },
        { provide: BookingHoldsService, useValue: holds },
        { provide: BookingSubmissionService, useValue: submission },
        { provide: BookingStaffService, useValue: staff },
        { provide: BookingLifecycleService, useValue: lifecycle },
        { provide: DocumentsService, useValue: documents },
        { provide: RequirementsService, useValue: requirements },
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

  const routes = [
    ['post', '/booking', 'create:booking', 'patient'],
    ['post', '/booking/from-hold', 'create:booking', 'patient'],
    ['post', `/booking/${id}/hold`, 'update:booking', 'patient'],
    ['get', `/booking/${id}/hold`, 'read:booking', 'patient'],
    ['patch', `/booking/${id}`, 'update:booking', 'patient'],
    ['post', `/booking/${id}/submit`, 'update:booking', 'patient'],
    ['post', `/booking/${id}/cancel`, 'update:booking', 'patient'],
    ['get', '/booking/mine', 'read:booking', 'patient'],
    ['get', `/booking/${id}`, 'read:booking', 'patient'],
    [
      'get',
      '/booking/requirements?type=consultation',
      'read:booking',
      'patient',
    ],
    ['post', `/booking/${id}/documents`, 'create:document', 'patient'],
    [
      'put',
      `/booking/${id}/documents/${doc}/replacement`,
      'create:document',
      'patient',
    ],
    ['get', `/booking/${id}/documents`, 'read:document', 'patient'],
    ['get', `/booking/${id}/documents/${doc}`, 'read:document', 'patient'],
    ['delete', `/booking/${id}/documents/${doc}`, 'delete:document', 'patient'],
    ['get', `/booking/${id}/staff`, 'read:booking', 'receptionist'],
    ['get', '/booking', 'read:review', 'receptionist'],
    ['post', `/booking/${id}/actions`, 'update:review', 'receptionist'],
    ['get', `/booking/${id}/staff/documents/${doc}`, 'read:document', 'doctor'],
    [
      'post',
      `/booking/${id}/staff/documents/${doc}/review`,
      'update:review',
      'receptionist',
    ],
  ] as const;

  it.each(routes)(
    'returns 403 before any workflow executes for %s %s without %s',
    async (method, path, permission, role) => {
      grants.delete(permission);
      await request(app.getHttpServer())
        [method](path)
        .set('Authorization', `Bearer ${role}`)
        .send({})
        .expect(403);
      for (const group of operations)
        for (const operation of Object.values(group))
          expect(operation).not.toHaveBeenCalled();
    },
  );

  it('checks current grants on every request even with the same valid token', async () => {
    booking.findMine.mockResolvedValue([]);
    await request(app.getHttpServer())
      .get('/booking/mine')
      .set('Authorization', 'Bearer patient')
      .expect(200);
    grants.delete('read:booking');
    await request(app.getHttpServer())
      .get('/booking/mine')
      .set('Authorization', 'Bearer patient')
      .expect(403);
    expect(booking.findMine).toHaveBeenCalledTimes(1);
  });

  it.each(['post', 'put'] as const)(
    'rejects forbidden multipart %s uploads before storage or metadata services execute',
    async (method) => {
      grants.delete('create:document');
      const path =
        method === 'post'
          ? `/booking/${id}/documents`
          : `/booking/${id}/documents/${doc}/replacement`;
      await request(app.getHttpServer())
        [method](path)
        .set('Authorization', 'Bearer patient')
        .attach('file', Buffer.from('private file fixture'), 'fixture.pdf')
        .expect(403);
      expect(documents.upload).not.toHaveBeenCalled();
      expect(documents.replaceRequestedDocument).not.toHaveBeenCalled();
    },
  );

  it('does not let a granted permission bypass the current role', async () => {
    currentRole = 'doctor';
    await request(app.getHttpServer())
      .post(`/booking/${id}/cancel`)
      .set('Authorization', 'Bearer patient')
      .send({ expectedStatus: 'APPROVED' })
      .expect(403);
    expect(lifecycle.transition).not.toHaveBeenCalled();
  });

  it('preserves the real patient ownership check after permission authorization', async () => {
    const owned = new BookingService(
      prisma as never,
      {} as never,
      {} as never,
      {} as never,
    );
    prisma.booking.findFirst.mockResolvedValue(null);
    booking.findOneForPatient.mockImplementation((...args) =>
      owned.findOneForPatient(args[0], args[1]),
    );
    await request(app.getHttpServer())
      .get(`/booking/${id}?patientId=another-patient`)
      .set('Authorization', 'Bearer patient')
      .expect(404);
    expect(prisma.booking.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id, patientId: 'patient' } }),
    );
  });

  it('keeps document ownership checks after permission authorization', async () => {
    const owned = new DocumentsService(
      prisma as never,
      {} as never,
      {} as never,
      {} as never,
    );
    prisma.booking.findFirst.mockResolvedValue(null);
    documents.listForBooking.mockImplementation((...args) =>
      owned.listForBooking(args[0], args[1]),
    );
    await request(app.getHttpServer())
      .get(`/booking/${id}/documents`)
      .set('Authorization', 'Bearer patient')
      .expect(404);
    expect(prisma.booking.findFirst).toHaveBeenCalledWith({
      where: { id, patientId: 'patient' },
    });
  });
});
