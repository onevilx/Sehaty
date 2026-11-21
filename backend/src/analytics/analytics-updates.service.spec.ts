import { EventEmitter2 } from '@nestjs/event-emitter';
import { AnalyticsUpdatesService } from './analytics-updates.service';

describe('Analytics realtime invalidation', () => {
  const prisma = { user: { findMany: jest.fn() } };
  const gateway = { emitToUser: jest.fn() };
  let events: EventEmitter2;
  let service: AnalyticsUpdatesService;
  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers();
    events = new EventEmitter2();
    service = new AnalyticsUpdatesService(
      events,
      prisma as never,
      gateway as never,
    );
    prisma.user.findMany.mockResolvedValue([{ id: 'authorized-admin' }]);
    service.onModuleInit();
  });
  afterEach(() => {
    service.onModuleDestroy();
    jest.useRealTimers();
  });
  it('coalesces committed mutations and owner events, without broadcasting metrics', async () => {
    events.emit('platform.mutation');
    events.emit('booking.approved');
    events.emit('consultation.completed');
    expect(gateway.emitToUser).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(100);
    expect(prisma.user.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          clinicMemberships: {
            some: { clinicId: 'clinic-main', staffRole: 'ADMIN' },
          },
          userRoles: {
            some: {
              role: {
                name: 'admin',
                rolePermissions: {
                  some: {
                    permission: { action: 'read', resource: 'analytics' },
                  },
                },
              },
            },
          },
        },
      }),
    );
    expect(gateway.emitToUser).toHaveBeenCalledWith(
      'authorized-admin',
      'analytics.updated',
      {},
    );
  });
  it('does not broadcast to users after their current analytics grant is removed', async () => {
    prisma.user.findMany.mockResolvedValue([]);
    events.emit('patient.called');
    await jest.advanceTimersByTimeAsync(100);
    expect(gateway.emitToUser).not.toHaveBeenCalled();
  });
  it('does not react to notification acknowledgements and removes listeners/timers on shutdown', async () => {
    events.emit('notification.read');
    await jest.advanceTimersByTimeAsync(100);
    expect(prisma.user.findMany).not.toHaveBeenCalled();
    events.emit('platform.mutation');
    service.onModuleDestroy();
    events.emit('platform.mutation');
    await jest.advanceTimersByTimeAsync(200);
    expect(gateway.emitToUser).not.toHaveBeenCalled();
  });
});
