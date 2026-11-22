import { BookingFsmService } from '../reception/booking-fsm.service';
import { BookingLifecycleService } from './booking-lifecycle.service';

describe('BookingLifecycleService realtime events', () => {
  it('emits booking.updated only after a successful status transaction commits', async () => {
    const order: string[] = [];
    const before = {
      id: 'booking-1',
      patientId: 'patient-1',
      resourceId: 'resource-1',
      slotId: 'slot-1',
      type: 'consultation',
      reason: null,
      status: 'IN_REVIEW',
      createdAt: new Date('2026-11-21T10:00:00.000Z'),
    };
    const after = { ...before, status: 'APPROVED' };
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: before.id }]),
      booking: {
        findUniqueOrThrow: jest
          .fn()
          .mockResolvedValueOnce(before)
          .mockResolvedValueOnce(after),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      document: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    const prisma = {
      $transaction: jest.fn(
        async (operation: (client: typeof tx) => unknown) => {
          const result = await operation(tx);
          order.push('commit');
          return result;
        },
      ),
    };
    const access = {
      getForStaff: jest.fn().mockResolvedValue({ reception: true }),
    };
    const emitter = {
      emitAsync: jest.fn(() => {
        order.push('emit');
        return Promise.resolve();
      }),
    };
    const service = new BookingLifecycleService(
      prisma as never,
      {} as never,
      new BookingFsmService(),
      access as never,
      emitter as never,
    );

    await service.transition(
      before.id,
      'approve',
      { userId: 'reception-1', roles: ['receptionist'] },
      'IN_REVIEW',
    );

    expect(order[0]).toBe('commit');
    expect(emitter.emitAsync).toHaveBeenCalledWith('booking.updated', {
      booking_id: 'booking-1',
      patient_id: 'patient-1',
      resource_id: 'resource-1',
      status: 'APPROVED',
      previous_status: 'IN_REVIEW',
    });
    expect(emitter.emitAsync).toHaveBeenCalledWith('booking.approved', {
      user_id: 'patient-1',
      booking_id: 'booking-1',
    });
  });
});
