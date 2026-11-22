import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ChatService } from './chat.service';

describe('ChatService', () => {
  let service: ChatService;

  const prismaMock = {
    booking: { findUnique: jest.fn() },
    resource: { findUnique: jest.fn() },
    clinicMember: { findUnique: jest.fn() },
    chatSession: { findFirst: jest.fn(), create: jest.fn() },
    chatMessage: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
  };

  const booking = {
    id: 'booking-1',
    patientId: 'patient-1',
    resourceId: 'resource-1',
  };

  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.$queryRaw.mockResolvedValue([{ id: booking.id }]);
    prismaMock.$transaction.mockImplementation(
      (operation: (tx: typeof prismaMock) => unknown) => operation(prismaMock),
    );
    service = new ChatService(prismaMock as never);
  });

  it('allows a patient to access their own booking', async () => {
    prismaMock.booking.findUnique.mockResolvedValue(booking);

    await expect(
      service.assertCanAccessBooking(
        { userId: 'patient-1', roles: ['patient'] },
        'booking-1',
      ),
    ).resolves.toEqual({ id: 'booking-1', patientId: 'patient-1' });

    expect(prismaMock.clinicMember.findUnique).not.toHaveBeenCalled();
  });

  it('denies a patient access to another patient booking', async () => {
    prismaMock.booking.findUnique.mockResolvedValue(booking);

    await expect(
      service.assertCanAccessBooking(
        { userId: 'patient-2', roles: ['patient'] },
        'booking-1',
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it.each([
    ['receptionist', 'RECEPTIONIST'],
    ['admin', 'ADMIN'],
  ])(
    'allows a current %s clinic member to access a booking chat',
    async (role, staffRole) => {
      prismaMock.booking.findUnique.mockResolvedValue(booking);
      prismaMock.resource.findUnique.mockResolvedValue({
        clinicId: 'clinic-1',
      });
      prismaMock.clinicMember.findUnique.mockResolvedValue({ staffRole });

      await expect(
        service.assertCanAccessBooking(
          { userId: 'staff-1', roles: [role] },
          'booking-1',
        ),
      ).resolves.toEqual({ id: 'booking-1', patientId: 'patient-1' });

      expect(prismaMock.clinicMember.findUnique).toHaveBeenCalledWith({
        where: {
          clinicId_userId: {
            clinicId: 'clinic-1',
            userId: 'staff-1',
          },
        },
        select: { staffRole: true },
      });
    },
  );

  it('denies a receptionist whose clinic membership was removed', async () => {
    prismaMock.booking.findUnique.mockResolvedValue(booking);
    prismaMock.resource.findUnique.mockResolvedValue({ clinicId: 'clinic-1' });
    prismaMock.clinicMember.findUnique.mockResolvedValue(null);

    await expect(
      service.assertCanAccessBooking(
        { userId: 'removed-staff', roles: ['receptionist'] },
        'booking-1',
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects access when the booking does not exist', async () => {
    prismaMock.booking.findUnique.mockResolvedValue(null);

    await expect(
      service.assertCanAccessBooking(
        { userId: 'patient-1', roles: ['patient'] },
        'missing-booking',
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it.each([
    { text: '', kind: 'text' },
    { text: '   ', kind: 'text' },
    { text: 'hello', kind: 'unsupported' },
  ])(
    'rejects invalid messages before persistence: $text/$kind',
    async (dto) => {
      await expect(
        service.sendMessage({ userId: 'patient-1', roles: ['patient'] }, {
          bookingId: 'booking-1',
          ...dto,
        } as never),
      ).rejects.toThrow(BadRequestException);

      expect(prismaMock.$transaction).not.toHaveBeenCalled();
      expect(prismaMock.chatMessage.create).not.toHaveBeenCalled();
    },
  );

  it('locks the booking before creating the first session and stores trimmed text', async () => {
    prismaMock.booking.findUnique.mockResolvedValue(booking);
    prismaMock.chatSession.findFirst.mockResolvedValue(null);
    prismaMock.chatSession.create.mockResolvedValue({ id: 'session-1' });
    let createArgument: unknown;
    const persistedMessage = {
      id: 'message-1',
      sessionId: 'session-1',
      senderId: 'patient-1',
      text: 'Hello',
      kind: 'text',
      sentAt: new Date('2026-11-21T10:00:00.000Z'),
      session: { bookingId: 'booking-1' },
    };
    prismaMock.chatMessage.create.mockImplementation((argument: unknown) => {
      createArgument = argument;
      return Promise.resolve(persistedMessage);
    });

    await expect(
      service.sendMessage(
        { userId: 'patient-1', roles: ['patient'] },
        { bookingId: 'booking-1', text: '  Hello  ', kind: 'text' },
      ),
    ).resolves.toMatchObject({
      id: 'message-1',
      text: 'Hello',
      sessionId: 'session-1',
    });

    expect(prismaMock.$queryRaw).toHaveBeenCalledTimes(1);
    expect(prismaMock.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      prismaMock.chatSession.findFirst.mock.invocationCallOrder[0],
    );
    expect(createArgument).toBeDefined();
    expect(createArgument).toHaveProperty('data.text', 'Hello');
    expect(createArgument).toHaveProperty('data.kind', 'text');
  });

  it('loads messages from every legacy OPEN session for the booking', async () => {
    prismaMock.booking.findUnique.mockResolvedValue(booking);
    prismaMock.chatMessage.findMany.mockResolvedValue([
      {
        id: 'message-1',
        sessionId: 'old-session',
        senderId: 'patient-1',
        text: 'First',
        kind: 'text',
        sentAt: new Date('2026-11-21T10:00:00.000Z'),
      },
      {
        id: 'message-2',
        sessionId: 'duplicate-session',
        senderId: 'staff-1',
        text: 'Second',
        kind: 'text',
        sentAt: new Date('2026-11-21T10:00:01.000Z'),
      },
    ]);

    await expect(
      service.getHistory(
        { userId: 'patient-1', roles: ['patient'] },
        'booking-1',
      ),
    ).resolves.toEqual([
      expect.objectContaining({
        id: 'message-1',
        sessionId: 'old-session',
        bookingId: 'booking-1',
      }),
      expect.objectContaining({
        id: 'message-2',
        sessionId: 'duplicate-session',
        bookingId: 'booking-1',
      }),
    ]);

    expect(prismaMock.chatMessage.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          session: { bookingId: 'booking-1', status: 'OPEN' },
        },
        orderBy: [{ sentAt: 'asc' }, { id: 'asc' }],
      }),
    );
  });
});
