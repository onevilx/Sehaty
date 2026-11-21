import { BookingUpdatesService } from './booking-updates.service';

describe('Booking status invalidations', () => {
  const prisma = {
    booking: { findUnique: jest.fn() },
    resource: { findUnique: jest.fn() },
    user: { findMany: jest.fn() },
  };
  const gateway = { emitToUser: jest.fn() };
  let service: BookingUpdatesService;
  beforeEach(() => {
    jest.resetAllMocks();
    service = new BookingUpdatesService(prisma as never, gateway as never);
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
      { id: 'admin-a' },
      { id: 'reception-a' },
      { id: 'doctor-a' },
      { id: 'doctor-a' },
    ]);
  });
  it('sends a minimal status event once to each patient and authorized staff recipient', async () => {
    await service.changed({ booking_id: 'booking-a' });
    expect(gateway.emitToUser.mock.calls.map(([id]) => id)).toEqual([
      'patient-a',
      'admin-a',
      'reception-a',
      'doctor-a',
    ]);
    for (const [, name, payload] of gateway.emitToUser.mock.calls) {
      expect(name).toBe('booking.updated');
      expect(payload).toEqual({
        bookingId: 'booking-a',
        resourceId: 'resource-a',
        status: 'APPROVED',
      });
    }
    expect(prisma.user.findMany).toHaveBeenCalledWith({
      where: {
        OR: expect.arrayContaining([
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
  it.each(['SUBMITTED', 'IN_REVIEW', 'REJECTED'])(
    'does not include doctor access for %s',
    async (status) => {
      prisma.booking.findUnique.mockResolvedValue({
        id: 'booking-a',
        patientId: 'patient-a',
        resourceId: 'resource-a',
        status,
      });
      prisma.user.findMany.mockResolvedValue([]);
      await service.changed({ booking_id: 'booking-a' });
      const clauses = prisma.user.findMany.mock.calls[0][0].where.OR;
      expect(clauses).toHaveLength(2);
      expect(gateway.emitToUser).toHaveBeenCalledTimes(1);
    },
  );
  it('invalidates the former approved doctor appointment on cancellation', async () => {
    prisma.booking.findUnique.mockResolvedValue({
      id: 'booking-a',
      patientId: 'patient-a',
      resourceId: 'resource-a',
      status: 'CANCELLED',
    });
    await service.changed({
      booking_id: 'booking-a',
      previous_status: 'APPROVED',
    });
    expect(prisma.user.findMany.mock.calls[0][0].where.OR).toHaveLength(3);
  });
  it('sends nothing for drafts or missing bookings/resources', async () => {
    prisma.booking.findUnique.mockResolvedValue(null);
    await service.changed({ booking_id: 'missing' });
    prisma.booking.findUnique.mockResolvedValue({ status: 'DRAFT' });
    await service.changed({ booking_id: 'draft' });
    prisma.booking.findUnique.mockResolvedValue({
      status: 'APPROVED',
      resourceId: 'missing',
    });
    prisma.resource.findUnique.mockResolvedValue(null);
    await service.changed({ booking_id: 'missing-resource' });
    expect(gateway.emitToUser).not.toHaveBeenCalled();
  });
});
