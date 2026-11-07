import { ConflictException, NotFoundException } from '@nestjs/common';
import { BookingFsmService } from './booking-fsm.service';
import { QueueService } from './queue.service';

describe('QueueService', () => {
  let service: QueueService;

  const transactionMock = {
    booking: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    queueEntry: {
      aggregate: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
  };

  const prismaMock = {
    booking: {
      findUnique: jest.fn(),
    },
    resource: {
      findUnique: jest.fn(),
    },
    queueEntry: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const appGatewayMock = {
    emitToRoom: jest.fn(),
  };

  const approvedBooking = {
    id: 'booking-1',
    status: 'APPROVED',
    patientId: 'patient-1',
    resourceId: 'resource-1',
  };

  const onlineResource = {
    id: 'resource-1',
    name: 'Test Doctor',
    status: 'ONLINE',
    avgServiceMin: 15,
  };

  beforeEach(() => {
    jest.resetAllMocks();

    service = new QueueService(
      prismaMock as never,
      new BookingFsmService(),
      appGatewayMock as never,
    );

    prismaMock.$transaction.mockImplementation(
      async (callback: (tx: typeof transactionMock) => unknown) =>
        callback(transactionMock),
    );
  });

  it('enqueues an approved booking and broadcasts the updated snapshot', async () => {
    const queueEntry = {
      id: 'queue-entry-1',
      bookingId: 'booking-1',
      resourceId: 'resource-1',
      position: 1,
      status: 'WAITING',
      enqueuedAt: new Date('2026-10-16T09:00:00.000Z'),
    };

    const snapshot = {
      resource: onlineResource,
      entries: [
        {
          id: 'queue-entry-1',
          bookingId: 'booking-1',
          position: 1,
          currentRank: 1,
          peopleAhead: 0,
          status: 'WAITING',
          enqueuedAt: new Date('2026-10-16T09:00:00.000Z'),
          estimatedMinutes: 0,
        },
      ],
    };

    prismaMock.booking.findUnique.mockResolvedValue(approvedBooking);
    prismaMock.resource.findUnique.mockResolvedValue(onlineResource);
    transactionMock.queueEntry.aggregate.mockResolvedValue({
      _max: {
        position: null,
      },
    });
    transactionMock.queueEntry.create.mockResolvedValue(queueEntry);
    prismaMock.queueEntry.findMany.mockResolvedValue([queueEntry]);

    await expect(service.enqueueBooking('booking-1')).resolves.toEqual({
      queueEntry,
      currentRank: 1,
      peopleAhead: 0,
      estimatedMinutes: 0,
    });
    expect(transactionMock.queueEntry.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          bookingId: 'booking-1',
          resourceId: 'resource-1',
          position: 1,
          status: 'WAITING',
        },
      }),
    );
    expect(transactionMock.queueEntry.aggregate).toHaveBeenCalledWith({
      where: {
        resourceId: 'resource-1',
      },
      _max: {
        position: true,
      },
    });

    expect(transactionMock.booking.update).toHaveBeenCalledWith({
      where: { id: 'booking-1' },
      data: { status: 'IN_QUEUE' },
    });

    expect(appGatewayMock.emitToRoom).toHaveBeenCalledWith(
      'resource:resource-1',
      'queue-updated',
      snapshot,
    );
  });

  it('assigns the next position after the highest stored position', async () => {
    const queueEntry = {
      id: 'queue-entry-8',
      bookingId: 'booking-1',
      resourceId: 'resource-1',
      position: 8,
      status: 'WAITING',
      enqueuedAt: new Date(),
    };

    prismaMock.booking.findUnique.mockResolvedValue(approvedBooking);
    prismaMock.resource.findUnique.mockResolvedValue(onlineResource);

    transactionMock.queueEntry.aggregate.mockResolvedValue({
      _max: {
        position: 7,
      },
    });

    transactionMock.queueEntry.create.mockResolvedValue(queueEntry);
    prismaMock.queueEntry.findMany.mockResolvedValue([queueEntry]);

    await service.enqueueBooking('booking-1');

    expect(transactionMock.queueEntry.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          bookingId: 'booking-1',
          resourceId: 'resource-1',
          position: 8,
          status: 'WAITING',
        },
      }),
    );
  });

  it('returns the existing entry without broadcasting when already queued', async () => {
    const existingQueueEntry = {
      id: 'queue-entry-1',
      bookingId: 'booking-1',
      resourceId: 'resource-1',
      position: 3,
      status: 'WAITING',
      enqueuedAt: new Date('2026-10-16T09:00:00.000Z'),
    };

    prismaMock.booking.findUnique.mockResolvedValue({
      ...approvedBooking,
      status: 'IN_QUEUE',
    });
    prismaMock.resource.findUnique.mockResolvedValue(onlineResource);
    prismaMock.queueEntry.findFirst.mockResolvedValue(existingQueueEntry);
    prismaMock.queueEntry.findMany.mockResolvedValue([existingQueueEntry]);

    await expect(service.enqueueBooking('booking-1')).resolves.toEqual({
      queueEntry: existingQueueEntry,
      currentRank: 1,
      peopleAhead: 0,
      estimatedMinutes: 0,
    });

    expect(prismaMock.$transaction).not.toHaveBeenCalled();
    expect(transactionMock.queueEntry.create).not.toHaveBeenCalled();
    expect(appGatewayMock.emitToRoom).not.toHaveBeenCalled();
  });

  it('throws when the booking does not exist', async () => {
    prismaMock.booking.findUnique.mockResolvedValue(null);

    await expect(service.enqueueBooking('missing-booking')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('throws when the booking is not approved', async () => {
    prismaMock.booking.findUnique.mockResolvedValue({
      ...approvedBooking,
      status: 'SUBMITTED',
    });
    prismaMock.resource.findUnique.mockResolvedValue(onlineResource);

    await expect(service.enqueueBooking('booking-1')).rejects.toThrow(
      ConflictException,
    );

    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it('throws when the resource is offline', async () => {
    prismaMock.booking.findUnique.mockResolvedValue(approvedBooking);
    prismaMock.resource.findUnique.mockResolvedValue({
      ...onlineResource,
      status: 'OFFLINE',
    });

    await expect(service.enqueueBooking('booking-1')).rejects.toThrow(
      ConflictException,
    );

    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it('returns active queue entries with calculated ETA values', async () => {
    prismaMock.resource.findUnique.mockResolvedValue(onlineResource);

    prismaMock.queueEntry.findMany.mockResolvedValue([
      {
        id: 'queue-entry-1',
        bookingId: 'booking-1',
        resourceId: 'resource-1',
        position: 8,
        status: 'WAITING',
        enqueuedAt: new Date('2026-10-16T09:00:00.000Z'),
      },
      {
        id: 'queue-entry-2',
        bookingId: 'booking-2',
        resourceId: 'resource-1',
        position: 11,
        status: 'WAITING',
        enqueuedAt: new Date('2026-10-16T09:05:00.000Z'),
      },
      {
        id: 'queue-entry-3',
        bookingId: 'booking-3',
        resourceId: 'resource-1',
        position: 15,
        status: 'CALLED',
        enqueuedAt: new Date('2026-10-16T09:10:00.000Z'),
      },
    ]);

    await expect(service.getQueueSnapshot('resource-1')).resolves.toEqual({
      resource: onlineResource,
      entries: [
        {
          id: 'queue-entry-1',
          bookingId: 'booking-1',
          position: 8,
          currentRank: 1,
          peopleAhead: 0,
          status: 'WAITING',
          enqueuedAt: new Date('2026-10-16T09:00:00.000Z'),
          estimatedMinutes: 0,
        },
        {
          id: 'queue-entry-2',
          bookingId: 'booking-2',
          position: 11,
          currentRank: 2,
          peopleAhead: 1,
          status: 'WAITING',
          enqueuedAt: new Date('2026-10-16T09:05:00.000Z'),
          estimatedMinutes: 15,
        },
        {
          id: 'queue-entry-3',
          bookingId: 'booking-3',
          position: 15,
          currentRank: 3,
          peopleAhead: 2,
          status: 'CALLED',
          enqueuedAt: new Date('2026-10-16T09:10:00.000Z'),
          estimatedMinutes: 30,
        },
      ],
    });
  });

  it('throws when the requested queue resource does not exist', async () => {
    prismaMock.resource.findUnique.mockResolvedValue(null);

    await expect(service.getQueueSnapshot('missing-resource')).rejects.toThrow(
      NotFoundException,
    );

    expect(prismaMock.queueEntry.findMany).not.toHaveBeenCalled();
  });
  it('calls a waiting queue entry and broadcasts the updated snapshot', async () => {
    const waitingQueueEntry = {
      id: 'queue-entry-1',
      bookingId: 'booking-1',
      resourceId: 'resource-1',
      position: 1,
      status: 'WAITING',
      enqueuedAt: new Date('2026-10-16T09:00:00.000Z'),
    };

    const calledQueueEntry = {
      ...waitingQueueEntry,
      status: 'CALLED',
    };

    const snapshot = {
      resource: onlineResource,
      entries: [
        {
          id: 'queue-entry-1',
          bookingId: 'booking-1',
          position: 1,
          currentRank: 1,
          peopleAhead: 0,
          status: 'CALLED',
          enqueuedAt: new Date('2026-10-16T09:00:00.000Z'),
          estimatedMinutes: 0,
        },
      ],
    };

    prismaMock.queueEntry.findUnique.mockResolvedValue(waitingQueueEntry);
    prismaMock.queueEntry.update.mockResolvedValue(calledQueueEntry);
    prismaMock.resource.findUnique.mockResolvedValue(onlineResource);
    prismaMock.queueEntry.findMany.mockResolvedValue([calledQueueEntry]);

    await expect(service.callQueueEntry('queue-entry-1')).resolves.toEqual(
      calledQueueEntry,
    );

    expect(prismaMock.queueEntry.update).toHaveBeenCalledWith({
      where: { id: 'queue-entry-1' },
      data: { status: 'CALLED' },
      select: {
        id: true,
        bookingId: true,
        resourceId: true,
        position: true,
        status: true,
        enqueuedAt: true,
      },
    });

    expect(appGatewayMock.emitToRoom).toHaveBeenCalledWith(
      'resource:resource-1',
      'queue-updated',
      snapshot,
    );
  });

  it('throws when the queue entry does not exist', async () => {
    prismaMock.queueEntry.findUnique.mockResolvedValue(null);

    await expect(service.callQueueEntry('missing-entry')).rejects.toThrow(
      NotFoundException,
    );

    expect(prismaMock.queueEntry.update).not.toHaveBeenCalled();
  });

  it('throws when the queue entry is not waiting', async () => {
    prismaMock.queueEntry.findUnique.mockResolvedValue({
      id: 'queue-entry-1',
      bookingId: 'booking-1',
      resourceId: 'resource-1',
      position: 1,
      status: 'CALLED',
      enqueuedAt: new Date('2026-10-16T09:00:00.000Z'),
    });

    await expect(service.callQueueEntry('queue-entry-1')).rejects.toThrow(
      ConflictException,
    );

    expect(prismaMock.queueEntry.update).not.toHaveBeenCalled();
  });
  it('starts a called queue entry and updates its booking transactionally', async () => {
    const calledQueueEntry = {
      id: 'queue-entry-1',
      bookingId: 'booking-1',
      resourceId: 'resource-1',
      position: 1,
      status: 'CALLED',
      enqueuedAt: new Date('2026-10-16T09:00:00.000Z'),
    };

    const inProgressQueueEntry = {
      ...calledQueueEntry,
      status: 'IN_PROGRESS',
    };

    const snapshot = {
      resource: onlineResource,
      entries: [
        {
          id: 'queue-entry-1',
          bookingId: 'booking-1',
          position: 1,
          currentRank: 1,
          peopleAhead: 0,
          status: 'IN_PROGRESS',
          enqueuedAt: calledQueueEntry.enqueuedAt,
          estimatedMinutes: 0,
        },
      ],
    };

    prismaMock.queueEntry.findUnique.mockResolvedValue(calledQueueEntry);

    transactionMock.booking.findUnique.mockResolvedValue({
      id: 'booking-1',
      status: 'IN_QUEUE',
    });

    transactionMock.booking.update.mockResolvedValue({
      id: 'booking-1',
      status: 'IN_PROGRESS',
    });

    transactionMock.queueEntry.update.mockResolvedValue(inProgressQueueEntry);

    prismaMock.resource.findUnique.mockResolvedValue(onlineResource);
    prismaMock.queueEntry.findMany.mockResolvedValue([inProgressQueueEntry]);

    await expect(service.startQueueEntry('queue-entry-1')).resolves.toEqual(
      inProgressQueueEntry,
    );

    expect(transactionMock.booking.update).toHaveBeenCalledWith({
      where: { id: 'booking-1' },
      data: { status: 'IN_PROGRESS' },
    });

    expect(transactionMock.queueEntry.update).toHaveBeenCalledWith({
      where: { id: 'queue-entry-1' },
      data: { status: 'IN_PROGRESS' },
      select: {
        id: true,
        bookingId: true,
        resourceId: true,
        position: true,
        status: true,
        enqueuedAt: true,
      },
    });

    expect(appGatewayMock.emitToRoom).toHaveBeenCalledWith(
      'resource:resource-1',
      'queue-updated',
      snapshot,
    );
  });
  it('completes an in-progress queue entry and its booking transactionally', async () => {
    const inProgressQueueEntry = {
      id: 'queue-entry-1',
      bookingId: 'booking-1',
      resourceId: 'resource-1',
      position: 1,
      status: 'IN_PROGRESS',
      enqueuedAt: new Date('2026-10-16T09:00:00.000Z'),
    };

    const completedQueueEntry = {
      ...inProgressQueueEntry,
      status: 'DONE',
    };

    const snapshot = {
      resource: onlineResource,
      entries: [],
    };

    prismaMock.queueEntry.findUnique.mockResolvedValue(inProgressQueueEntry);

    transactionMock.booking.findUnique.mockResolvedValue({
      id: 'booking-1',
      status: 'IN_PROGRESS',
    });

    transactionMock.booking.update.mockResolvedValue({
      id: 'booking-1',
      status: 'DONE',
    });

    transactionMock.queueEntry.update.mockResolvedValue(completedQueueEntry);

    prismaMock.resource.findUnique.mockResolvedValue(onlineResource);
    prismaMock.queueEntry.findMany.mockResolvedValue([]);

    await expect(service.completeQueueEntry('queue-entry-1')).resolves.toEqual(
      completedQueueEntry,
    );

    expect(transactionMock.booking.update).toHaveBeenCalledWith({
      where: { id: 'booking-1' },
      data: { status: 'DONE' },
    });

    expect(transactionMock.queueEntry.update).toHaveBeenCalledWith({
      where: { id: 'queue-entry-1' },
      data: { status: 'DONE' },
      select: {
        id: true,
        bookingId: true,
        resourceId: true,
        position: true,
        status: true,
        enqueuedAt: true,
      },
    });

    expect(appGatewayMock.emitToRoom).toHaveBeenCalledWith(
      'resource:resource-1',
      'queue-updated',
      snapshot,
    );
  });

  it('throws when the queue entry to complete does not exist', async () => {
    prismaMock.queueEntry.findUnique.mockResolvedValue(null);

    await expect(service.completeQueueEntry('missing-entry')).rejects.toThrow(
      NotFoundException,
    );

    expect(prismaMock.$transaction).not.toHaveBeenCalled();
    expect(appGatewayMock.emitToRoom).not.toHaveBeenCalled();
  });

  it('throws when the queue entry is not in progress', async () => {
    prismaMock.queueEntry.findUnique.mockResolvedValue({
      id: 'queue-entry-1',
      bookingId: 'booking-1',
      resourceId: 'resource-1',
      position: 1,
      status: 'CALLED',
      enqueuedAt: new Date('2026-10-16T09:00:00.000Z'),
    });

    await expect(service.completeQueueEntry('queue-entry-1')).rejects.toThrow(
      ConflictException,
    );

    expect(prismaMock.$transaction).not.toHaveBeenCalled();
    expect(appGatewayMock.emitToRoom).not.toHaveBeenCalled();
  });

  it('throws when the associated booking is not in progress', async () => {
    prismaMock.queueEntry.findUnique.mockResolvedValue({
      id: 'queue-entry-1',
      bookingId: 'booking-1',
      resourceId: 'resource-1',
      position: 1,
      status: 'IN_PROGRESS',
      enqueuedAt: new Date('2026-10-16T09:00:00.000Z'),
    });

    transactionMock.booking.findUnique.mockResolvedValue({
      id: 'booking-1',
      status: 'IN_QUEUE',
    });

    await expect(service.completeQueueEntry('queue-entry-1')).rejects.toThrow(
      ConflictException,
    );

    expect(transactionMock.booking.update).not.toHaveBeenCalled();
    expect(transactionMock.queueEntry.update).not.toHaveBeenCalled();
    expect(appGatewayMock.emitToRoom).not.toHaveBeenCalled();
  });
});
