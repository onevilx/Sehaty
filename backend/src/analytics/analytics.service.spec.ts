import { AnalyticsService } from './analytics.service';

describe('AnalyticsService clinic-day metrics', () => {
  const prisma = {
    clinic: { findUnique: jest.fn() },
    resource: { findMany: jest.fn() },
    booking: { count: jest.fn(), findUnique: jest.fn() },
    queueEntry: { findUnique: jest.fn() },
    analyticsVisit: { aggregate: jest.fn(), groupBy: jest.fn() },
    $executeRaw: jest.fn(),
  };
  let service: AnalyticsService;
  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-11-01T15:00:00.000Z'));
    service = new AnalyticsService(prisma as never);
    prisma.clinic.findUnique.mockResolvedValue({
      timezone: 'America/New_York',
    });
    prisma.resource.findMany.mockResolvedValue([
      { id: 'doctor-1', name: 'Doctor', type: 'DOCTOR' },
    ]);
    prisma.booking.count.mockResolvedValue(4);
    prisma.analyticsVisit.aggregate.mockResolvedValue({
      _avg: { waitMin: 12.4 },
    });
    prisma.analyticsVisit.groupBy.mockResolvedValue([
      { resourceId: 'doctor-1', _count: { bookingId: 2 } },
    ]);
  });
  afterEach(() => jest.useRealTimers());
  it('uses a clinic-local 25-hour DST day rather than the server midnight', async () => {
    const result = await service.getSummary();
    expect(prisma.booking.count).toHaveBeenCalledWith({
      where: {
        resourceId: { in: ['doctor-1'] },
        createdAt: {
          gte: new Date('2026-11-01T04:00:00Z'),
          lt: new Date('2026-11-02T05:00:00Z'),
        },
      },
    });
    expect(result).toMatchObject({
      bookingsToday: 4,
      averageWaitMin: 12,
      patientsSeenToday: 2,
      doctorLoad: [{ resourceId: 'doctor-1', name: 'Doctor', patientsSeen: 2 }],
    });
  });
  it('returns no measured wait instead of fabricating a value', async () => {
    prisma.analyticsVisit.aggregate.mockResolvedValue({
      _avg: { waitMin: null },
    });
    prisma.analyticsVisit.groupBy.mockResolvedValue([]);
    const result = await service.getSummary();
    expect(result.averageWaitMin).toBeNull();
    expect(result.patientsSeenToday).toBe(0);
  });
  it('does not write metrics for unknown queue events', async () => {
    prisma.queueEntry.findUnique.mockResolvedValue(null);
    prisma.booking.findUnique.mockResolvedValue(null);
    await service.recordCall({ booking_id: 'missing' });
    await service.recordCompletion({ booking_id: 'missing' });
    expect(prisma.$executeRaw).not.toHaveBeenCalled();
  });
});
