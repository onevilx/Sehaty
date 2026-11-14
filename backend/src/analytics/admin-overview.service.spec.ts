import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { AdminOverviewService } from './admin-overview.service';

describe('Admin overview scheduled cohorts', () => {
  const prisma = {
    user: { findUnique: jest.fn() },
    resource: { findMany: jest.fn() },
    booking: { findMany: jest.fn() },
    queueEntry: { findMany: jest.fn() },
    slot: { findMany: jest.fn() },
  };
  const resources = [
    { id: 'doctor-1', name: 'Doctor A', type: 'DOCTOR', status: 'ONLINE' },
    { id: 'machine-1', name: 'ECG', type: 'MACHINE', status: 'MAINTENANCE' },
  ];
  const user = () => ({
    userRoles: [
      {
        role: {
          name: 'admin',
          rolePermissions: [
            { permission: { action: 'read', resource: 'analytics' } },
          ],
        },
      },
    ],
    clinicMemberships: [
      {
        clinicId: 'clinic-main',
        staffRole: 'ADMIN',
        clinic: {
          id: 'clinic-main',
          name: 'Clinic',
          timezone: 'America/New_York',
        },
      },
    ],
  });
  const booking = (
    id: string,
    status: string,
    startAt = '2026-11-01T15:00:00Z',
    resourceId = 'doctor-1',
  ) => ({
    id,
    resourceId,
    status,
    slot: { resourceId, startAt: new Date(startAt) },
  });
  let service: AdminOverviewService;
  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-11-01T15:00:00Z'));
    service = new AdminOverviewService(prisma as never);
    prisma.user.findUnique.mockResolvedValue(user());
    prisma.resource.findMany.mockResolvedValue(resources);
    prisma.booking.findMany.mockResolvedValue([]);
    prisma.queueEntry.findMany.mockResolvedValue([]);
    prisma.slot.findMany.mockResolvedValue([]);
  });
  afterEach(() => jest.useRealTimers());

  it('requires the current admin role, analytics grant and clinic ADMIN membership', async () => {
    for (const account of [
      null,
      { ...user(), userRoles: [] },
      { ...user(), clinicMemberships: [] },
      {
        ...user(),
        userRoles: [{ role: { name: 'admin', rolePermissions: [] } }],
      },
    ]) {
      prisma.user.findUnique.mockResolvedValue(account);
      await expect(service.operations('admin')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    }
    expect(prisma.resource.findMany).not.toHaveBeenCalled();
  });

  it('uses the scheduled appointment and a full 25-hour clinic DST day', async () => {
    await service.operations('admin');
    expect(prisma.booking.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: { not: 'DRAFT' },
          slot: {
            startAt: {
              gte: new Date('2026-11-01T04:00:00Z'),
              lt: new Date('2026-11-02T05:00:00Z'),
            },
          },
        }),
      }),
    );
    expect(prisma.resource.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { clinicId: 'clinic-main', status: { not: 'RETIRED' } },
      }),
    );
  });

  it('keeps active wait separate from historical service-start measurements', async () => {
    const rows = [
      booking('approved', 'APPROVED'),
      booking('waiting', 'IN_QUEUE'),
      booking('called', 'IN_QUEUE'),
      booking('done', 'DONE'),
    ];
    prisma.booking.findMany.mockResolvedValue(rows);
    prisma.queueEntry.findMany.mockResolvedValue([
      {
        bookingId: 'waiting',
        resourceId: 'doctor-1',
        status: 'WAITING',
        enqueuedAt: new Date('2026-11-01T14:46:00Z'),
        booking: { resourceId: 'doctor-1' },
      },
      {
        bookingId: 'called',
        resourceId: 'doctor-1',
        status: 'CALLED',
        enqueuedAt: new Date('2026-11-01T14:00:00Z'),
        booking: { resourceId: 'doctor-1' },
      },
    ]);
    prisma.slot.findMany.mockResolvedValue([
      { resourceId: 'doctor-1' },
      { resourceId: 'doctor-1' },
    ]);
    const result = await service.operations('admin');
    expect(result).toMatchObject({
      bookingsToday: 4,
      averageWaitMin: 14,
      completedVisits: 1,
      flow: { scheduled: 1, waiting: 1, called: 1, inService: 0, completed: 1 },
    });
    expect(result.resources[0]).toMatchObject({ booked: 4, capacity: 2 });
    expect((await service.analytics('admin', {})).averageWaitMin).toBeNull();
  });

  it('preserves an earlier arrival and ignores future timestamps for active wait', async () => {
    prisma.queueEntry.findMany.mockResolvedValue([
      {
        bookingId: 'early',
        resourceId: 'doctor-1',
        status: 'WAITING',
        enqueuedAt: new Date('2026-11-01T03:00:00Z'),
        booking: { resourceId: 'doctor-1' },
      },
      {
        bookingId: 'future',
        resourceId: 'doctor-1',
        status: 'WAITING',
        enqueuedAt: new Date('2026-11-01T16:00:00Z'),
        booking: { resourceId: 'doctor-1' },
      },
    ]);
    expect((await service.operations('admin')).averageWaitMin).toBe(720);
  });

  it('returns unavailable values for failed modules while retaining the roster and other metrics', async () => {
    prisma.booking.findMany.mockResolvedValue([booking('done', 'DONE')]);
    prisma.queueEntry.findMany.mockRejectedValue(
      new Error('queue unavailable'),
    );
    prisma.slot.findMany.mockRejectedValue(new Error('slots unavailable'));
    const result = await service.operations('admin');
    expect(result).toMatchObject({
      modules: { bookings: true, queue: false, capacity: false },
      bookingsToday: 1,
      completedVisits: 1,
      patientsWaiting: null,
      averageWaitMin: null,
    });
    expect(result.flow.scheduled).toBeNull();
    expect(result.resources[0]).toMatchObject({
      booked: 1,
      capacity: null,
      inService: null,
    });
  });

  it('returns zero for successful empty data and excludes mismatched booking/slot resources', async () => {
    prisma.booking.findMany.mockResolvedValue([
      {
        ...booking('wrong', 'DONE'),
        slot: { resourceId: 'other', startAt: new Date() },
      },
    ]);
    const result = await service.operations('admin');
    expect(result).toMatchObject({
      bookingsToday: 0,
      patientsWaiting: 0,
      completedVisits: 0,
      averageWaitMin: null,
    });
  });

  it('queries inclusive custom local dates, fills zero days and reconciles outcomes', async () => {
    prisma.booking.findMany.mockResolvedValue([
      booking('a', 'DONE', '2026-11-01T04:00:00Z'),
      booking('b', 'CANCELLED', '2026-11-02T20:00:00Z'),
      booking('c', 'REJECTED', '2026-11-02T20:00:00Z', 'machine-1'),
      booking('d', 'SUBMITTED', '2026-11-02T20:00:00Z'),
    ]);
    const result = await service.analytics('admin', {
      range: 'custom',
      from: '2026-11-01',
      to: '2026-11-03',
    });
    expect(prisma.booking.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          slot: {
            startAt: {
              gte: new Date('2026-11-01T04:00:00Z'),
              lt: new Date('2026-11-04T05:00:00Z'),
            },
          },
        }),
      }),
    );
    expect(result.series.map((point) => point.bookings)).toEqual([1, 3, 0]);
    expect(result.outcomes).toEqual({
      completed: 1,
      cancelled: 1,
      rejected: 1,
      pending: 1,
    });
    expect(result.resources.map((row) => row.totalBookings)).toEqual([3, 1]);
    expect(result.waitHistoryAvailable).toBe(false);
  });

  it('groups 30 days into complete weeks plus a final partial group', async () => {
    const result = await service.analytics('admin', { range: '30' });
    expect(result.series).toHaveLength(5);
    expect(result.series[0]).toMatchObject({
      from: '2026-10-03',
      to: '2026-10-09',
    });
    expect(result.series[4]).toMatchObject({
      from: '2026-10-31',
      to: '2026-11-01',
    });
  });

  it('rejects impossible, reversed, missing or excessive custom ranges', async () => {
    for (const dates of [
      { from: '2026-02-30', to: '2026-03-01' },
      { from: '2026-11-02', to: '2026-11-01' },
      { from: '', to: '' },
      { from: '2024-01-01', to: '2026-11-01' },
    ]) {
      await expect(
        service.analytics('admin', { range: 'custom', ...dates }),
      ).rejects.toBeInstanceOf(BadRequestException);
    }
    expect(prisma.booking.findMany).not.toHaveBeenCalled();
  });

  it('rejects resources outside the permitted clinic and scopes selected-resource reads', async () => {
    await expect(
      service.analytics('admin', { resourceId: 'outside' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await service.analytics('admin', { resourceId: 'machine-1' });
    expect(prisma.booking.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ resourceId: { in: ['machine-1'] } }),
      }),
    );
  });
});
