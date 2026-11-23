import { NotificationsService } from './notifications.service';
import { Prisma } from '@prisma/client';

describe('NotificationsService', () => {
  let service: NotificationsService;

  const prismaMock = {
    booking: { findUnique: jest.fn() },
    resource: { findUnique: jest.fn() },
    user: { findMany: jest.fn() },
    notification: {
      create: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  };

  const gatewayMock = {
    emitToUser: jest.fn(),
  };

  beforeEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
    service = new NotificationsService(
      prismaMock as never,
      gatewayMock as never,
    );
  });

  it('stores a notification and emits it only to the target user', async () => {
    const notification = {
      id: 'notification-1',
      userId: 'patient-1',
      type: 'patient.called',
      payload: {
        bookingId: 'booking-1',
      },
      isRead: false,
      createdAt: new Date('2026-11-07T10:00:00.000Z'),
    };

    prismaMock.notification.create.mockResolvedValue(notification);

    await expect(
      service.create('patient-1', 'patient.called', {
        bookingId: 'booking-1',
      }),
    ).resolves.toEqual(notification);

    expect(prismaMock.notification.create).toHaveBeenCalledWith({
      data: {
        id: expect.any(String),
        userId: 'patient-1',
        type: 'patient.called',
        payload: {
          bookingId: 'booking-1',
        },
      },
    });
    expect(gatewayMock.emitToUser).toHaveBeenCalledTimes(1);
    expect(gatewayMock.emitToUser).toHaveBeenCalledWith(
      'patient-1',
      'notification',
      notification,
    );
  });

  it('creates an approval notification with booking context', async () => {
    prismaMock.booking.findUnique.mockResolvedValue({
      patientId: 'patient-1',
      resourceId: 'machine-1',
      status: 'APPROVED',
    });
    prismaMock.resource.findUnique.mockResolvedValue({
      type: 'MACHINE',
      clinicId: 'clinic-main',
      userId: null,
    });
    const createSpy = jest
      .spyOn(service, 'create')
      .mockResolvedValue({} as never);

    await service.onBookingApproved({
      user_id: 'patient-1',
      booking_id: 'booking-1',
    });

    expect(createSpy).toHaveBeenCalledWith('patient-1', 'booking.approved', {
      bookingId: 'booking-1',
      message: 'Your booking has been approved!',
    });
  });

  it('creates a rejection alert with a booking link and no free-text reason', async () => {
    const createSpy = jest
      .spyOn(service, 'create')
      .mockResolvedValue({} as never);

    await service.onBookingRejected({
      user_id: 'patient-1',
      booking_id: 'booking-1',
      reason: 'The insurance document is unreadable',
    });

    expect(createSpy).toHaveBeenCalledWith('patient-1', 'booking.rejected', {
      bookingId: 'booking-1',
      message: 'Your booking has been rejected.',
    });
  });

  it('strips clinical free text before storing and delivering rejection alerts', async () => {
    prismaMock.notification.create.mockImplementation(async ({ data }) => data);
    await service.create('patient-1', 'booking.rejected', {
      bookingId: 'booking-1',
      reason: 'Sensitive clinical rejection detail',
      message: 'Sensitive clinical rejection detail',
    });
    const safePayload = {
      bookingId: 'booking-1',
      message: 'Your booking has been rejected.',
    };
    expect(prismaMock.notification.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ payload: safePayload }),
    });
    expect(gatewayMock.emitToUser).toHaveBeenCalledWith(
      'patient-1',
      'notification',
      expect.objectContaining({ payload: safePayload }),
    );
  });

  it('redacts legacy rejection rows when listing, acknowledging or replaying alerts', async () => {
    const legacy = {
      id: 'notification-1',
      userId: 'patient-1',
      type: 'booking.rejected',
      payload: {
        bookingId: 'booking-1',
        reason: 'Clinical detail',
        message: 'Clinical detail',
      },
    };
    const safe = {
      ...legacy,
      payload: {
        bookingId: 'booking-1',
        message: 'Your booking has been rejected.',
      },
    };
    prismaMock.notification.findMany.mockResolvedValue([legacy]);
    prismaMock.notification.update.mockResolvedValue({
      ...legacy,
      isRead: true,
    });
    await expect(service.findAllForUser('patient-1')).resolves.toEqual([safe]);
    await expect(
      service.markAsRead('notification-1', 'patient-1'),
    ).resolves.toEqual({ ...safe, isRead: true });
    prismaMock.notification.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Duplicate', {
        code: 'P2002',
        clientVersion: '5.22.0',
      }),
    );
    prismaMock.notification.findUniqueOrThrow.mockResolvedValue(legacy);
    await expect(
      service.create('patient-1', 'booking.rejected', {
        bookingId: 'booking-1',
      }),
    ).resolves.toEqual(safe);
    expect(gatewayMock.emitToUser).not.toHaveBeenCalled();
  });

  it.each([
    {
      listener: 'onPatientCheckedIn' as const,
      type: 'patient.checked_in',
      message: 'You have been checked in.',
    },
    {
      listener: 'onPatientCalled' as const,
      type: 'patient.called',
      message: "It's your turn! Please proceed to the consultation room.",
    },
    {
      listener: 'onConsultationStarted' as const,
      type: 'consultation.started',
      message: 'Your consultation has started.',
    },
    {
      listener: 'onConsultationCompleted' as const,
      type: 'consultation.completed',
      message: 'Your consultation has been completed.',
    },
  ])(
    'creates the $type lifecycle notification',
    async ({ listener, type, message }) => {
      const createSpy = jest
        .spyOn(service, 'create')
        .mockResolvedValue({} as never);

      await service[listener]({
        user_id: 'patient-1',
        booking_id: 'booking-1',
      });

      expect(createSpy).toHaveBeenCalledWith('patient-1', type, {
        bookingId: 'booking-1',
        message,
      });
    },
  );
  it('sends staff chat alerts only to the booking patient without message content', async () => {
    const create = jest.spyOn(service, 'create').mockResolvedValue({} as never);
    prismaMock.booking.findUnique.mockResolvedValue({
      patientId: 'patient-a',
      resourceId: 'doctor-a',
    });
    await service.onChatMessage({
      booking_id: 'booking-a',
      sender_id: 'receptionist',
    });
    expect(create).toHaveBeenCalledWith('patient-a', 'chat.message.created', {
      bookingId: 'booking-a',
    });
    expect(prismaMock.user.findMany).not.toHaveBeenCalled();
  });
  it('routes patient chat only to current clinic staff, excluding the sender', async () => {
    const create = jest.spyOn(service, 'create').mockResolvedValue({} as never);
    prismaMock.booking.findUnique.mockResolvedValue({
      patientId: 'patient-a',
      resourceId: 'doctor-a',
    });
    prismaMock.resource.findUnique.mockResolvedValue({ clinicId: 'clinic-a' });
    prismaMock.user.findMany.mockResolvedValue([{ id: 'clinic-a-reception' }]);
    await service.onChatMessage({
      booking_id: 'booking-a',
      sender_id: 'patient-a',
    });
    expect(prismaMock.user.findMany).toHaveBeenCalledWith({
      where: {
        id: { not: 'patient-a' },
        OR: [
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
        ],
      },
      select: { id: true },
    });
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith(
      'clinic-a-reception',
      'chat.message.created',
      { bookingId: 'booking-a' },
    );
  });
  it('never sends chat notifications for unknown bookings', async () => {
    const create = jest.spyOn(service, 'create').mockResolvedValue({} as never);
    prismaMock.booking.findUnique.mockResolvedValue(null);
    await service.onChatMessage({
      booking_id: 'missing',
      sender_id: 'patient-a',
    });
    expect(create).not.toHaveBeenCalled();
  });
});
