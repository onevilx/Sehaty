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
    },
    $transaction: jest.fn(),
  };

  const approvedBooking = {
    id: 'booking-1',
    status: 'APPROVED',
    patientId: 'patient-1',
    resourceId: 'resource-1',
  };

  const onlineResource = {
    id: 'resource-1',
    status: 'ONLINE',
    avgServiceMin: 15,
  };

  beforeEach(() => {
    jest.clearAllMocks();

    service = new QueueService(
      prismaMock as never,
      new BookingFsmService(),
    );

    prismaMock.$transaction.mockImplementation(
      async (callback: (tx: typeof transactionMock) => unknown) =>
        callback(transactionMock),
    );
  });

  it('enqueues an approved booking at position one', async () => {
    const queueEntry = {
      id: 'queue-entry-1',
      bookingId: 'booking-1',
      resourceId: 'resource-1',
      position: 1,
      status: 'WAITING',
      enqueuedAt: new Date('2026-10-16T09:00:00.000Z'),
    };

    prismaMock.booking.findUnique.mockResolvedValue(approvedBooking);
    prismaMock.resource.findUnique.mockResolvedValue(onlineResource);
    transactionMock.queueEntry.count.mockResolvedValue(0);
    transactionMock.queueEntry.create.mockResolvedValue(queueEntry);

    await expect(service.enqueueBooking('booking-1')).resolves.toEqual({
      queueEntry,
      estimatedMinutes: 0,
    });

    expect(transactionMock.booking.update).toHaveBeenCalledWith({
      where: { id: 'booking-1' },
      data: { status: 'IN_QUEUE' },
    });

    expect(transactionMock.queueEntry.create).toHaveBeenCalledWith({
      data: {
        bookingId: 'booking-1',
        resourceId: 'resource-1',
        position: 1,
        status: 'WAITING',
      },
      select: {
        id: true,
        bookingId: true,
        resourceId: true,
        position: true,
        status: true,
        enqueuedAt: true,
      },
    });
  });

  it('returns the existing queue entry for an already queued booking', async () => {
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
});