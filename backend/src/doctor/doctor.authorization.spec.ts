jest.mock('@nestjs/jwt', () => ({ JwtService: class JwtService {} }));
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  DoctorController,
  PatientSummaryController,
} from './doctor.controller';
import { DoctorService } from './doctor.service';
import { AnalyticsController } from '../analytics/analytics.controller';
import { AnalyticsService } from '../analytics/analytics.service';
import { AdminOverviewService } from '../analytics/admin-overview.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { PermissionsService } from '../auth/permissions.service';
import { PrismaService } from '../prisma/prisma.service';

describe('Dev5 HTTP authorization and input validation', () => {
  let app: INestApplication;
  const doctor = {
    day: jest.fn(),
    week: jest.fn(),
    patients: jest.fn(),
    patient: jest.fn(),
    consultation: jest.fn(),
    save: jest.fn(),
    history: jest.fn(),
    report: jest.fn(),
    finalize: jest.fn(),
    summaries: jest.fn(),
    summary: jest.fn(),
  };
  const analytics = { getSummary: jest.fn(), getExport: jest.fn() };
  const overview = {
    operations: jest.fn(),
    analytics: jest.fn(),
    assertAccess: jest.fn(),
  };
  const prisma = { user: { findUnique: jest.fn() } };
  let grants: string[];
  let currentRole: string | undefined;
  beforeEach(async () => {
    jest.resetAllMocks();
    grants = ['read', 'update'];
    currentRole = undefined;
    prisma.user.findUnique.mockImplementation(
      async ({ where }: { where: { id: string } }) => {
        const role = ['doctor', 'patient', 'admin', 'receptionist'].find(
          (name) => where.id === `${name}-verified-id`,
        );
        return role
          ? {
              id: where.id,
              email: `${role}@sehaty.test`,
              userRoles: [
                {
                  role: {
                    name: currentRole ?? role,
                    rolePermissions: grants.map((action) => ({
                      permission: { action, resource: 'booking' },
                    })),
                  },
                },
              ],
            }
          : null;
      },
    );
    const module = await Test.createTestingModule({
      controllers: [
        DoctorController,
        PatientSummaryController,
        AnalyticsController,
      ],
      providers: [
        JwtAuthGuard,
        RolesGuard,
        PermissionsService,
        { provide: PrismaService, useValue: prisma },
        { provide: DoctorService, useValue: doctor },
        { provide: AnalyticsService, useValue: analytics },
        { provide: AdminOverviewService, useValue: overview },
        {
          provide: JwtService,
          useValue: {
            verifyAsync: jest.fn(async (token: string) => {
              if (
                !['doctor', 'patient', 'admin', 'receptionist'].includes(token)
              )
                throw new Error('Invalid JWT');
              return {
                sub: `${token}-verified-id`,
                email: `${token}@sehaty.test`,
                roles: [token],
              };
            }),
          },
        },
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

  it('rejects guests before reading doctor data', async () => {
    await request(app.getHttpServer()).get('/doctor/day').expect(401);
    expect(doctor.day).not.toHaveBeenCalled();
  });
  it.each(['patient', 'receptionist', 'admin'])(
    'denies doctor routes for %s',
    async (role) => {
      await request(app.getHttpServer())
        .get('/doctor/day')
        .set('Authorization', `Bearer ${role}`)
        .expect(403);
      expect(doctor.day).not.toHaveBeenCalled();
    },
  );
  it('uses the verified doctor identity for the day board', async () => {
    doctor.day.mockResolvedValue({ slots: [] });
    await request(app.getHttpServer())
      .get('/doctor/day?date=2026-11-09')
      .set('Authorization', 'Bearer doctor')
      .expect(200);
    expect(doctor.day).toHaveBeenCalledWith('doctor-verified-id', '2026-11-09');
  });
  it('uses verified identity for the weekly board and denies other roles', async () => {
    doctor.week.mockResolvedValue({ days: [] });
    await request(app.getHttpServer()).get('/doctor/week').expect(401);
    await request(app.getHttpServer())
      .get('/doctor/week')
      .set('Authorization', 'Bearer patient')
      .expect(403);
    await request(app.getHttpServer())
      .get('/doctor/week?date=2026-11-09&userId=someone-else')
      .set('Authorization', 'Bearer doctor')
      .expect(200);
    expect(doctor.week).toHaveBeenCalledTimes(1);
    expect(doctor.week).toHaveBeenCalledWith(
      'doctor-verified-id',
      '2026-11-09',
    );
  });
  it('rejects client-selected doctor identity in consultation writes', async () => {
    await request(app.getHttpServer())
      .put('/doctor/consultations/booking-1')
      .set('Authorization', 'Bearer doctor')
      .send({ note: 'Note', instructions: '', doctorUserId: 'another-doctor' })
      .expect(400);
    expect(doctor.save).not.toHaveBeenCalled();
  });
  it('rejects oversized notes', async () => {
    await request(app.getHttpServer())
      .put('/doctor/consultations/booking-1')
      .set('Authorization', 'Bearer doctor')
      .send({ note: 'x'.repeat(10001), instructions: '' })
      .expect(400);
    expect(doctor.save).not.toHaveBeenCalled();
  });
  it('saves notes using verified identity', async () => {
    doctor.save.mockResolvedValue({ id: 'note-1' });
    await request(app.getHttpServer())
      .put('/doctor/consultations/booking-1')
      .set('Authorization', 'Bearer doctor')
      .send({ note: 'Note', instructions: 'Instructions' })
      .expect(200);
    expect(doctor.save).toHaveBeenCalledWith(
      'doctor-verified-id',
      'booking-1',
      { note: 'Note', instructions: 'Instructions' },
    );
  });
  it('uses verified doctor identity for filtered consultation history and reports', async () => {
    doctor.history.mockResolvedValue({ items: [] });
    await request(app.getHttpServer())
      .get(
        '/doctor/consultations?scope=all&month=2026-11&report=finalized&page=1',
      )
      .set('Authorization', 'Bearer doctor')
      .expect(200);
    expect(doctor.history).toHaveBeenCalledWith(
      'doctor-verified-id',
      expect.objectContaining({
        scope: 'all',
        month: '2026-11',
        report: 'finalized',
        page: 1,
      }),
    );
    await request(app.getHttpServer())
      .get('/doctor/consultations/booking-1/report')
      .set('Authorization', 'Bearer patient')
      .expect(403);
    await request(app.getHttpServer())
      .get('/doctor/consultations?doctorUserId=foreign')
      .set('Authorization', 'Bearer doctor')
      .expect(400);
    await request(app.getHttpServer())
      .get('/doctor/consultations?month=2026-99')
      .set('Authorization', 'Bearer doctor')
      .expect(400);
    await request(app.getHttpServer())
      .get('/doctor/consultations?page=-1')
      .set('Authorization', 'Bearer doctor')
      .expect(400);
  });
  it('requires an explicit version and verified identity for finalization', async () => {
    for (const body of [
      {},
      { version: -1 },
      { version: '1' },
      { version: 1, doctorUserId: 'forged' },
    ]) {
      await request(app.getHttpServer())
        .post('/doctor/consultations/booking-1/finalize')
        .set('Authorization', 'Bearer doctor')
        .send(body)
        .expect(400);
    }
    await request(app.getHttpServer())
      .post('/doctor/consultations/booking-1/finalize')
      .set('Authorization', 'Bearer patient')
      .send({ version: 1 })
      .expect(403);
    expect(doctor.finalize).not.toHaveBeenCalled();
    await request(app.getHttpServer())
      .post('/doctor/consultations/booking-1/finalize')
      .set('Authorization', 'Bearer doctor')
      .send({ version: 2 })
      .expect(201);
    expect(doctor.finalize).toHaveBeenCalledWith(
      'doctor-verified-id',
      'booking-1',
      2,
    );
  });
  it('rejects invalid private fields and client-selected publication state', async () => {
    for (const fields of [
      { clinicalReason: null },
      { clinicalPlan: 123 },
      { clinicalHistory: 'x'.repeat(10001) },
      { state: 'FINALIZED' },
      { finalizedAt: new Date().toISOString() },
    ]) {
      await request(app.getHttpServer())
        .put('/doctor/consultations/booking-1')
        .set('Authorization', 'Bearer doctor')
        .send({ note: 'Public', instructions: '', ...fields })
        .expect(400);
    }
    expect(doctor.save).not.toHaveBeenCalled();
  });
  it('uses the verified patient identity for visit summaries', async () => {
    doctor.summary.mockResolvedValue({ note: 'Shared note' });
    await request(app.getHttpServer())
      .get('/visits/booking-1?patientId=someone-else')
      .set('Authorization', 'Bearer patient')
      .expect(200);
    expect(doctor.summary).toHaveBeenCalledWith(
      'patient-verified-id',
      'booking-1',
    );
  });
  it('does not allow a doctor to read the patient summary endpoint', async () => {
    await request(app.getHttpServer())
      .get('/visits/booking-1')
      .set('Authorization', 'Bearer doctor')
      .expect(403);
  });
  it.each([
    ['get', '/doctor/day', 'day', 'read'],
    ['get', '/doctor/week', 'week', 'read'],
    ['get', '/doctor/patients', 'patients', 'read'],
    ['get', '/doctor/patients/patient-1', 'patient', 'read'],
    ['get', '/doctor/consultations', 'history', 'read'],
    ['get', '/doctor/consultations/booking-1', 'consultation', 'read'],
    ['get', '/doctor/consultations/booking-1/report', 'report', 'read'],
    ['put', '/doctor/consultations/booking-1', 'save', 'update'],
    ['post', '/doctor/consultations/booking-1/finalize', 'finalize', 'update'],
  ] as const)(
    'blocks %s %s immediately after its grant is removed',
    async (method, path, operation, action) => {
      grants = grants.filter((grant) => grant !== action);
      await request(app.getHttpServer())
        [method](path)
        .set('Authorization', 'Bearer doctor')
        .send(
          method === 'put'
            ? { note: 'private', instructions: '' }
            : { version: 1 },
        )
        .expect(403);
      expect(doctor[operation]).not.toHaveBeenCalled();
    },
  );
  it.each(['/visits', '/visits/booking-1'])(
    'blocks %s after the patient read-booking grant is removed',
    async (path) => {
      grants = [];
      await request(app.getHttpServer())
        .get(path)
        .set('Authorization', 'Bearer patient')
        .expect(403);
      expect(doctor.summaries).not.toHaveBeenCalled();
      expect(doctor.summary).not.toHaveBeenCalled();
    },
  );
  it('does not trust an old doctor role in the token', async () => {
    currentRole = 'patient';
    await request(app.getHttpServer())
      .get('/doctor/day')
      .set('Authorization', 'Bearer doctor')
      .expect(403);
    expect(doctor.day).not.toHaveBeenCalled();
  });
  it('requires JWT for analytics', async () => {
    await request(app.getHttpServer()).get('/analytics/summary').expect(401);
    expect(analytics.getSummary).not.toHaveBeenCalled();
  });
  it.each(['patient', 'doctor', 'receptionist'])(
    'denies analytics for %s',
    async (role) => {
      await request(app.getHttpServer())
        .get('/analytics/summary')
        .set('Authorization', `Bearer ${role}`)
        .expect(403);
      await request(app.getHttpServer())
        .get('/analytics/export')
        .set('Authorization', `Bearer ${role}`)
        .expect(403);
      expect(analytics.getSummary).not.toHaveBeenCalled();
    },
  );
  it('allows admin analytics', async () => {
    analytics.getSummary.mockResolvedValue({ bookingsToday: 2 });
    await request(app.getHttpServer())
      .get('/analytics/summary')
      .set('Authorization', 'Bearer admin')
      .expect(200);
    expect(analytics.getSummary).toHaveBeenCalledTimes(1);
  });
});
