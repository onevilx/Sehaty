import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { EventEmitter2, EventEmitterModule } from '@nestjs/event-emitter';
import { BookingRealtimeService } from './booking-realtime.service';
import { BookingUpdatesService } from '../gateway/booking-updates.service';
import { AppGateway } from '../gateway/app.gateway';
import { PermissionsService } from '../auth/permissions.service';
import { PrismaService } from '../prisma/prisma.service';
import { BOOKING_UPDATED_EVENT } from './booking-events';

describe('One authorized booking event delivery path', () => {
  let app: INestApplication;
  let events: EventEmitter2;
  let gateway: AppGateway;
  const deliveries: { room: string; event: string; payload: unknown }[] = [];
  const prisma = {
    booking: { findUnique: jest.fn() },
    resource: { findUnique: jest.fn() },
    user: { findMany: jest.fn(), findUnique: jest.fn() },
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [EventEmitterModule.forRoot()],
      providers: [
        BookingRealtimeService,
        BookingUpdatesService,
        PermissionsService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: AppGateway,
          useFactory: (permissions: PermissionsService) =>
            new AppGateway(permissions),
          inject: [PermissionsService],
        },
      ],
    }).compile();
    app = module.createNestApplication();
    app.useLogger(false);
    await app.init();
    events = module.get(EventEmitter2);
    gateway = module.get(AppGateway);
    gateway.server = {
      to: (room: string) => ({
        emit: (event: string, payload: unknown) =>
          deliveries.push({ room, event, payload }),
      }),
    } as never;
  });
  afterAll(() => app.close());
  beforeEach(() => {
    jest.resetAllMocks();
    deliveries.length = 0;
    prisma.booking.findUnique.mockResolvedValue({
      id: 'booking-a',
      patientId: 'patient-a',
      resourceId: 'resource-a',
      status: 'APPROVED',
    });
    prisma.resource.findUnique.mockResolvedValue({
      clinicId: 'clinic-a',
      type: 'DOCTOR',
      userId: 'doctor-a',
    });
    prisma.user.findMany.mockResolvedValue([
      { id: 'reception-a' },
      { id: 'revoked-grant' },
      { id: 'doctor-a' },
    ]);
    prisma.user.findUnique.mockImplementation(async ({ where }) => ({
      id: where.id,
      email: 'fixture@test',
      userRoles: [
        {
          role: {
            name: 'fixture',
            rolePermissions:
              where.id === 'revoked-grant'
                ? []
                : [{ permission: { action: 'read', resource: 'booking' } }],
          },
        },
      ],
    }));
  });
  const publish = (status = 'APPROVED', previous_status?: string) =>
    events.emitAsync(BOOKING_UPDATED_EVENT, {
      booking_id: 'booking-a',
      patient_id: 'untrusted-patient',
      resource_id: 'untrusted-resource',
      status,
      previous_status,
    });
  it('uses committed DB routing and delivers once to authorized Patient, Reception and Doctor only', async () => {
    await publish('REJECTED'); // The database, not an old event snapshot, is authoritative.
    await events.emitAsync('booking.approved', { booking_id: 'booking-a' });
    expect(deliveries.map((d) => d.room)).toEqual([
      'user:patient-a',
      'user:reception-a',
      'user:doctor-a',
    ]);
    for (const delivery of deliveries)
      expect(delivery).toMatchObject({
        event: 'booking.updated',
        payload: {
          bookingId: 'booking-a',
          resourceId: 'resource-a',
          status: 'APPROVED',
        },
      });
    expect(prisma.user.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.user.findMany).toHaveBeenCalledWith({
      where: {
        OR: expect.arrayContaining([
          {
            userRoles: { some: { role: { name: 'admin' } } },
            clinicMemberships: {
              some: { clinicId: 'clinic-a', staffRole: 'ADMIN' },
            },
          },
          {
            userRoles: { some: { role: { name: 'receptionist' } } },
            clinicMemberships: {
              some: { clinicId: 'clinic-a', staffRole: 'RECEPTIONIST' },
            },
          },
          {
            id: 'doctor-a',
            userRoles: { some: { role: { name: 'doctor' } } },
            clinicMemberships: {
              some: { clinicId: 'clinic-a', staffRole: 'DOCTOR' },
            },
          },
        ]),
      },
      select: { id: true },
    });
  });
  it('rechecks grants on every event instead of trusting an established personal room', async () => {
    await publish();
    deliveries.length = 0;
    prisma.user.findUnique.mockResolvedValue({ id: 'revoked', userRoles: [] });
    await publish();
    expect(deliveries).toEqual([]);
  });
  it('preserves Doctor removal updates after an approved cancellation', async () => {
    prisma.booking.findUnique.mockResolvedValue({
      id: 'booking-a',
      patientId: 'patient-a',
      resourceId: 'resource-a',
      status: 'CANCELLED',
    });
    await publish('CANCELLED', 'APPROVED');
    expect(deliveries.some((d) => d.room === 'user:doctor-a')).toBe(true);
    expect(deliveries[0].payload).toEqual({
      bookingId: 'booking-a',
      resourceId: 'resource-a',
      status: 'CANCELLED',
    });
  });
  it.each(['DRAFT', 'missing booking', 'missing resource'])(
    'does not deliver %s data',
    async (state) => {
      if (state === 'DRAFT')
        prisma.booking.findUnique.mockResolvedValue({ status: 'DRAFT' });
      if (state === 'missing booking')
        prisma.booking.findUnique.mockResolvedValue(null);
      if (state === 'missing resource')
        prisma.resource.findUnique.mockResolvedValue(null);
      await publish();
      expect(deliveries).toEqual([]);
    },
  );
});
