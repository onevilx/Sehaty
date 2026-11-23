jest.mock('@nestjs/jwt', () => ({ JwtService: class JwtService {} }));
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { PermissionsService } from '../auth/permissions.service';
import { PrismaService } from '../prisma/prisma.service';
import { SlotsService } from '../slots/slots.service';
import { BookingFsmService } from '../reception/booking-fsm.service';
import { ReceptionController } from '../reception/reception.controller';
import { ReceptionService } from '../reception/reception.service';
import { QueueService } from '../reception/queue.service';
import { BookingController } from './booking.controller';
import { BookingService } from './booking.service';
import { BookingHoldsService } from './booking-holds.service';
import { BookingSubmissionService } from './booking-submission.service';
import { BookingStaffService } from './booking-staff.service';
import { BookingLifecycleService } from './booking-lifecycle.service';
import { BookingAccessService } from './booking-access.service';

// Real HTTP controllers, guards, access and lifecycle services. Persistence and
// transaction rollback are in-memory doubles; no application database is used.
describe('Protected booking rejection explanation', () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const explanation = 'Please contact reception to arrange a different visit.';
  const actor = { userId: 'receptionist', roles: ['receptionist'] };
  let app: INestApplication;
  let booking: Record<string, any>;
  let grants: Set<string>;
  let committed: boolean;
  let failCommit: boolean;
  const prisma = {
    user: { findUnique: jest.fn() },
    booking: {
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      updateMany: jest.fn(),
    },
    resource: { findUnique: jest.fn() },
    clinicMember: { findUnique: jest.fn() },
    slot: { findUnique: jest.fn() },
    document: { findMany: jest.fn() },
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
  };
  const slots = { restoreForBooking: jest.fn() };
  const events = { emitAsync: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    committed = false;
    failCommit = false;
    grants = new Set(['read:booking', 'read:review', 'update:review']);
    booking = {
      id,
      patientId: 'patient',
      resourceId: 'doctor-resource',
      slotId: 'slot-fixture',
      type: 'consultation',
      reason: 'The patient original appointment reason',
      rejectionReason: null,
      status: 'IN_REVIEW',
      createdAt: new Date('2035-01-01T09:00:00Z'),
    };
    prisma.user.findUnique.mockImplementation(async ({ where }) => ({
      id: where.id,
      email: 'fixture@sehaty.test',
      fullName: 'Synthetic fixture',
      userRoles: [
        {
          role: {
            name:
              where.id === 'outside-staff'
                ? 'receptionist'
                : where.id === 'other-patient'
                  ? 'patient'
                  : where.id,
            rolePermissions: [...grants].map((grant) => {
              const [action, resource] = grant.split(':');
              return { permission: { action, resource } };
            }),
          },
        },
      ],
    }));
    prisma.$queryRaw.mockResolvedValue([{ id }]);
    prisma.booking.findUnique.mockImplementation(async () => ({ ...booking }));
    prisma.booking.findUniqueOrThrow.mockImplementation(async () => ({
      ...booking,
    }));
    prisma.booking.findFirst.mockImplementation(async ({ where }) =>
      where.id === id && where.patientId === booking.patientId
        ? { ...booking }
        : null,
    );
    prisma.booking.findMany.mockImplementation(async ({ where }) =>
      where.patientId === booking.patientId ? [{ ...booking }] : [],
    );
    prisma.booking.updateMany.mockImplementation(async ({ where, data }) => {
      if (where.id !== id || where.status !== booking.status)
        return { count: 0 };
      booking = { ...booking, ...data };
      return { count: 1 };
    });
    prisma.resource.findUnique.mockResolvedValue({
      id: booking.resourceId,
      clinicId: 'clinic-fixture',
      type: 'DOCTOR',
      name: 'Synthetic resource',
      userId: 'doctor',
    });
    prisma.clinicMember.findUnique.mockImplementation(async ({ where }) =>
      where.clinicId_userId.userId === 'receptionist'
        ? { staffRole: 'RECEPTIONIST' }
        : null,
    );
    prisma.slot.findUnique.mockResolvedValue({
      id: booking.slotId,
      resourceId: booking.resourceId,
    });
    prisma.document.findMany.mockResolvedValue([]);
    prisma.$transaction.mockImplementation(async (operation) => {
      const before = { ...booking };
      try {
        const result = await operation(prisma);
        if (failCommit) throw new Error('Synthetic commit failure');
        committed = true;
        return result;
      } catch (error) {
        booking = before;
        throw error;
      }
    });
    slots.restoreForBooking.mockResolvedValue({
      slotId: booking.slotId,
      restored: true,
    });
    events.emitAsync.mockImplementation(async () => {
      expect(committed).toBe(true);
    });
    const module = await Test.createTestingModule({
      controllers: [BookingController, ReceptionController],
      providers: [
        JwtAuthGuard,
        RolesGuard,
        PermissionsService,
        BookingService,
        BookingStaffService,
        BookingLifecycleService,
        BookingAccessService,
        BookingFsmService,
        ReceptionService,
        {
          provide: JwtService,
          useValue: {
            verifyAsync: async (identity: string) => ({
              sub: identity,
              email: 'fixture@sehaty.test',
              roles: [
                identity === 'outside-staff'
                  ? 'receptionist'
                  : identity === 'other-patient'
                    ? 'patient'
                    : identity,
              ],
            }),
          },
        },
        { provide: PrismaService, useValue: prisma },
        { provide: SlotsService, useValue: slots },
        { provide: EventEmitter2, useValue: events },
        { provide: BookingHoldsService, useValue: {} },
        { provide: BookingSubmissionService, useValue: {} },
        { provide: QueueService, useValue: {} },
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

  function reject(
    path = `/booking/${id}/actions`,
    reason: unknown = explanation,
    identity = 'receptionist',
  ) {
    const body = {
      action: 'reject',
      reason,
      ...(path.startsWith('/booking') ? { expectedStatus: 'IN_REVIEW' } : {}),
    };
    return request(app.getHttpServer())
      .post(path)
      .set('Authorization', `Bearer ${identity}`)
      .send(body);
  }

  it.each([`/booking/${id}/actions`, `/reviews/${id}/action`])(
    'saves the explanation through %s and returns it on fresh authorized reads',
    async (path) => {
      const response = await reject(path, `  ${explanation}  `).expect(200);
      expect(response.body.booking).toMatchObject({
        status: 'REJECTED',
        rejectionReason: explanation,
        reason: booking.reason,
      });
      expect(prisma.booking.updateMany).toHaveBeenCalledWith({
        where: { id, status: 'IN_REVIEW' },
        data: { status: 'REJECTED', rejectionReason: explanation },
      });
      for (const read of [
        `/booking/${id}`,
        '/booking/mine',
        `/booking/${id}/staff`,
        `/reviews/${id}`,
      ]) {
        const identity =
          read.endsWith('/staff') || read.startsWith('/reviews')
            ? 'receptionist'
            : 'patient';
        const { body } = await request(app.getHttpServer())
          .get(read)
          .set('Authorization', `Bearer ${identity}`)
          .expect(200);
        const record = Array.isArray(body) ? body[0] : (body.booking ?? body);
        expect(record.rejectionReason).toBe(explanation);
        expect(record.reason).toBe('The patient original appointment reason');
      }
      expect(events.emitAsync).toHaveBeenCalledWith('booking.rejected', {
        user_id: 'patient',
        booking_id: id,
      });
      expect(JSON.stringify(events.emitAsync.mock.calls)).not.toContain(
        explanation,
      );
    },
  );

  it.each([`/booking/${id}/actions`, `/reviews/${id}/action`])(
    'does not overwrite the saved explanation or re-emit on a retry through %s',
    async (path) => {
      await reject(path).expect(200);
      const repeated = await reject(path, 'A different explanation').expect(
        200,
      );
      expect(repeated.body.booking.rejectionReason).toBe(explanation);
      if (path.startsWith('/reviews'))
        expect(repeated.body.reason).toBe(explanation);
      expect(prisma.booking.updateMany).toHaveBeenCalledTimes(1);
      expect(slots.restoreForBooking).toHaveBeenCalledTimes(1);
      expect(
        events.emitAsync.mock.calls.filter(
          ([name]) => name === 'booking.rejected',
        ),
      ).toHaveLength(1);
    },
  );

  it.each(['x', '   ', 'a'.repeat(1001), 42, null])(
    'rejects invalid explanation %p before writing',
    async (reason) => {
      await reject(undefined, reason).expect(400);
      expect(booking.status).toBe('IN_REVIEW');
      expect(booking.rejectionReason).toBeNull();
      expect(prisma.booking.updateMany).not.toHaveBeenCalled();
      expect(events.emitAsync).not.toHaveBeenCalled();
    },
  );

  it('keeps legacy rejection requests without an explanation compatible', async () => {
    await request(app.getHttpServer())
      .post(`/booking/${id}/actions`)
      .set('Authorization', 'Bearer receptionist')
      .send({ action: 'reject', expectedStatus: 'IN_REVIEW' })
      .expect(200);
    expect(booking.rejectionReason).toBeNull();
  });

  it.each(['restore', 'commit'])(
    'rolls status and explanation back on %s failure without emitting',
    async (failure) => {
      if (failure === 'restore')
        slots.restoreForBooking.mockRejectedValue(
          new Error('Synthetic restore failure'),
        );
      else failCommit = true;
      const service = app.get(BookingLifecycleService);
      await expect(
        service.transition(id, 'reject', actor, 'IN_REVIEW', explanation),
      ).rejects.toThrow();
      expect(booking.status).toBe('IN_REVIEW');
      expect(booking.rejectionReason).toBeNull();
      expect(events.emitAsync).not.toHaveBeenCalled();
    },
  );

  it.each(['wrong-state', 'lost-update'])(
    'leaves the explanation unchanged on %s conflict',
    async (failure) => {
      if (failure === 'wrong-state') booking.status = 'SUBMITTED';
      else prisma.booking.updateMany.mockResolvedValue({ count: 0 });
      await reject().expect(409);
      expect(booking.rejectionReason).toBeNull();
      expect(events.emitAsync).not.toHaveBeenCalled();
    },
  );

  it('returns 403 with no write after the review permission is revoked', async () => {
    grants.delete('update:review');
    await reject().expect(403);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.booking.updateMany).not.toHaveBeenCalled();
  });

  it('prevents unrelated patients and staff outside the clinic reading or changing the explanation', async () => {
    await reject().expect(200);
    prisma.booking.updateMany.mockClear();
    await request(app.getHttpServer())
      .get(`/booking/${id}`)
      .set('Authorization', 'Bearer other-patient')
      .expect(404);
    const other = await request(app.getHttpServer())
      .get('/booking/mine')
      .set('Authorization', 'Bearer other-patient')
      .expect(200);
    expect(other.body).toEqual([]);
    for (const read of [`/booking/${id}/staff`, `/reviews/${id}`]) {
      await request(app.getHttpServer())
        .get(read)
        .set('Authorization', 'Bearer outside-staff')
        .expect(404);
    }
    await reject(
      undefined,
      'Unauthorized new explanation',
      'outside-staff',
    ).expect(404);
    expect(booking.rejectionReason).toBe(explanation);
    expect(prisma.booking.updateMany).not.toHaveBeenCalled();
  });

  it('requires authentication and current read permissions to retrieve the explanation', async () => {
    await request(app.getHttpServer()).get(`/booking/${id}`).expect(401);
    booking.status = 'REJECTED';
    booking.rejectionReason = explanation;
    grants.delete('read:booking');
    await request(app.getHttpServer())
      .get(`/booking/${id}`)
      .set('Authorization', 'Bearer patient')
      .expect(403);
  });
});
