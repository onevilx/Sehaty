import { BookingRealtimeService } from './booking-realtime.service';

describe('BookingRealtimeService', () => {
  const prisma = {
    resource: { findUnique: jest.fn() },
    clinicMember: { findMany: jest.fn() },
  };
  const gateway = { emitToUser: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('sends minimal booking updates only to the patient and current reception staff', async () => {
    prisma.resource.findUnique.mockResolvedValue({ clinicId: 'clinic-1' });
    prisma.clinicMember.findMany.mockResolvedValue([
      { userId: 'reception-1' },
      { userId: 'admin-1' },
      { userId: 'reception-1' },
    ]);
    const service = new BookingRealtimeService(
      prisma as never,
      gateway as never,
    );

    await service.handleBookingUpdated({
      booking_id: 'booking-1',
      patient_id: 'patient-1',
      resource_id: 'resource-1',
      status: 'APPROVED',
    });

    expect(prisma.clinicMember.findMany).toHaveBeenCalledWith({
      where: {
        clinicId: 'clinic-1',
        staffRole: { in: ['RECEPTIONIST', 'ADMIN'] },
      },
      select: { userId: true },
    });
    expect(gateway.emitToUser).toHaveBeenCalledTimes(3);
    for (const userId of ['patient-1', 'reception-1', 'admin-1']) {
      expect(gateway.emitToUser).toHaveBeenCalledWith(
        userId,
        'booking-updated',
        {
          bookingId: 'booking-1',
          resourceId: 'resource-1',
          status: 'APPROVED',
        },
      );
    }
  });

  it('does not broadcast when the booking resource no longer exists', async () => {
    prisma.resource.findUnique.mockResolvedValue(null);
    const service = new BookingRealtimeService(
      prisma as never,
      gateway as never,
    );

    await service.handleBookingUpdated({
      booking_id: 'booking-1',
      patient_id: 'patient-1',
      resource_id: 'missing-resource',
      status: 'CANCELLED',
    });

    expect(prisma.clinicMember.findMany).not.toHaveBeenCalled();
    expect(gateway.emitToUser).not.toHaveBeenCalled();
  });
});
