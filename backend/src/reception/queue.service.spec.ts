import {
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { BookingFsmService } from './booking-fsm.service';
import { QueueService } from './queue.service';

describe('QueueService', () => {
  let service: QueueService;

  const transactionMock = {
    booking: {
      update: jest.fn(),
    },
    queueEntry: {
      count: jest.fn(),
      create: jest.fn(),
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
      findFirst: jest.fn(),
      findMany: jest.fn(),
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
    jest.clearAllMocks();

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
          status: 'WAITING',
          enqueuedAt: new Date('2026-10-16T09:00:00.000Z'),
          estimatedMinutes: 0,
        },
      ],
    };

    prismaMock.booking.findUnique.mockResolvedValue(approvedBooking);
    prismaMock.resource.findUnique.mockResolvedValue(onlineResource);
    transactionMock.queueEntry.count.mockResolvedValue(0);
    transactionMock.queueEntry.create.mockResolvedValue(queueEntry);
    prismaMock.queueEntry.findMany.mockResolvedValue([queueEntry]);

    await expect(service.enqueueBooking('booking-1')).resolves.toEqual({
      queueEntry,
      estimatedMinutes: 0,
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

    await expect(service.enqueueBooking('booking-1')).resolves.toEqual({
      queueEntry: existingQueueEntry,
      estimatedMinutes: 30,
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
        position: 1,
        status: 'WAITING',
        enqueuedAt: new Date('2026-10-16T09:00:00.000Z'),
      },
      {
        id: 'queue-entry-2',
        bookingId: 'booking-2',
        resourceId: 'resource-1',
        position: 2,
        status: 'WAITING',
        enqueuedAt: new Date('2026-10-16T09:05:00.000Z'),
      },
      {
        id: 'queue-entry-3',
        bookingId: 'booking-3',
        resourceId: 'resource-1',
        position: 3,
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
          position: 1,
          status: 'WAITING',
          enqueuedAt: new Date('2026-10-16T09:00:00.000Z'),
          estimatedMinutes: 0,
        },
        {
          id: 'queue-entry-2',
          bookingId: 'booking-2',
          position: 2,
          status: 'WAITING',
          enqueuedAt: new Date('2026-10-16T09:05:00.000Z'),
          estimatedMinutes: 15,
        },
        {
          id: 'queue-entry-3',
          bookingId: 'booking-3',
          position: 3,
          status: 'CALLED',
          enqueuedAt: new Date('2026-10-16T09:10:00.000Z'),
          estimatedMinutes: 30,
        },
      ],
    });
  });

  it('throws when the requested queue resource does not exist', async () => {
    prismaMock.resource.findUnique.mockResolvedValue(null);

    await expect(
      service.getQueueSnapshot('missing-resource'),
    ).rejects.toThrow(NotFoundException);

    expect(prismaMock.queueEntry.findMany).not.toHaveBeenCalled();
  });
});