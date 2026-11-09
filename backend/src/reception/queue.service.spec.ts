import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { BookingAccessService } from '../booking/booking-access.service';
import { QueueService } from './queue.service';

describe('QueueService', () => {
  let service: QueueService;

  const lifecycleMock = {
    transitionInTransaction: jest.fn(),
    emitAfterCommit: jest.fn(),
  };
  const transactionMock = {
    $queryRaw: jest.fn(),
    booking: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    queueEntry: {
      aggregate: jest.fn(),
      create: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      updateMany: jest.fn(),
    },
  };

  const prismaMock = {
    clinicMember: { findUnique: jest.fn() },
    booking: {
      findUnique: jest.fn(),
    },
    resource: {
      findUnique: jest.fn(),
    },
    queueEntry: {
      count: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      updateMany: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const appGatewayMock = {
    emitToRoom: jest.fn(),
    emitToUser: jest.fn(),
  };

  const eventEmitterMock = {
    emitAsync: jest.fn(),
  };

  const approvedBooking = {
    id: 'booking-1',
    slotId: 'slot-1',
    status: 'APPROVED',
    patientId: 'patient-1',
    resourceId: 'resource-1',
  };

  const onlineResource = {
    id: 'resource-1',
    clinicId: 'clinic-1',
    type: 'DOCTOR',
    userId: 'doctor-1',
    name: 'Test Doctor',
    status: 'ONLINE',
    avgServiceMin: 15,
  };

  const publicResource = {
    id: onlineResource.id,
    name: onlineResource.name,
    status: onlineResource.status,
    avgServiceMin: onlineResource.avgServiceMin,
  };

  const adminActor = {
    userId: 'admin-1',
    roles: ['admin'],
  };

  const assignedDoctorActor = {
    userId: 'doctor-1',
    roles: ['doctor'],
  };

  const otherDoctorActor = {
    userId: 'doctor-2',
    roles: ['doctor'],
  };

  beforeEach(() => {
    jest.resetAllMocks();

    service = new QueueService(
      prismaMock as never,
      lifecycleMock as never,
      appGatewayMock as never,
      eventEmitterMock as never,
      new BookingAccessService(),
    );

    prismaMock.resource.findUnique.mockResolvedValue(onlineResource);
    transactionMock.$queryRaw.mockResolvedValue([{ id: 'booking-1' }]);
    lifecycleMock.transitionInTransaction.mockResolvedValue({ events: [] });
    lifecycleMock.emitAfterCommit.mockResolvedValue(undefined);
    prismaMock.clinicMember.findUnique.mockImplementation(
      ({ where }: { where: { clinicId_userId: { userId: string } } }) =>
        Promise.resolve({
          staffRole: where.clinicId_userId.userId.startsWith('admin')
            ? 'ADMIN'
            : 'DOCTOR',
        }),
    );
    prismaMock.$transaction.mockImplementation(
      (callback: (tx: typeof transactionMock) => Promise<unknown>) =>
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
      resource: publicResource,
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
    transactionMock.booking.findUnique.mockResolvedValue(approvedBooking);
    transactionMock.queueEntry.aggregate.mockResolvedValue({
      _max: {
        position: null,
      },
    });
    transactionMock.queueEntry.create.mockResolvedValue(queueEntry);
    prismaMock.queueEntry.findMany.mockResolvedValue([queueEntry]);
    prismaMock.queueEntry.findUnique.mockResolvedValue({
      ...queueEntry,
      resource: {
        avgServiceMin: onlineResource.avgServiceMin,
      },
    });
    prismaMock.queueEntry.count.mockResolvedValue(0);

    await expect(
      service.enqueueBooking('booking-1', adminActor),
    ).resolves.toEqual({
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

    expect(lifecycleMock.transitionInTransaction).toHaveBeenCalledWith(
      transactionMock,
      'booking-1',
      'check_in',
      adminActor,
      'APPROVED',
    );
    expect(transactionMock.booking.update).not.toHaveBeenCalled();

    expect(eventEmitterMock.emitAsync).toHaveBeenCalledWith(
      'patient.checked_in',
      {
        user_id: 'patient-1',
        booking_id: 'booking-1',
      },
    );

    expect(appGatewayMock.emitToRoom).toHaveBeenCalledWith(
      'resource:resource-1',
      'queue-updated',
      snapshot,
    );
    expect(appGatewayMock.emitToUser).toHaveBeenCalledWith(
      'patient-1',
      'queue-status-updated',
      {
        bookingId: 'booking-1',
        status: 'WAITING',
        currentRank: 1,
        peopleAhead: 0,
        estimatedMinutes: 0,
      },
    );
  });

  it('retries raw row-lock serialization failures and emits check-in only once', async () => {
    const entry = {
      id: 'queue-entry-1',
      bookingId: 'booking-1',
      resourceId: 'resource-1',
      position: 1,
      status: 'WAITING',
      enqueuedAt: new Date(),
    };
    prismaMock.booking.findUnique.mockResolvedValue(approvedBooking);
    transactionMock.booking.findUnique.mockResolvedValue(approvedBooking);
    transactionMock.queueEntry.aggregate.mockResolvedValue({
      _max: { position: null },
    });
    transactionMock.queueEntry.create.mockResolvedValue(entry);
    prismaMock.queueEntry.findMany.mockResolvedValue([entry]);
    prismaMock.queueEntry.findUnique.mockResolvedValue({
      ...entry,
      resource: { avgServiceMin: 15 },
    });
    prismaMock.queueEntry.count.mockResolvedValue(0);
    prismaMock.$transaction.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('serialization failure', {
        code: 'P2010',
        clientVersion: 'test',
        meta: { code: '40001' },
      }),
    );
    await service.enqueueBooking('booking-1', adminActor);
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(2);
    expect(transactionMock.queueEntry.create).toHaveBeenCalledTimes(1);
    expect(eventEmitterMock.emitAsync).toHaveBeenCalledTimes(1);
  });

  it('returns 409 after exhausting serialization retries instead of leaking a database error', async () => {
    prismaMock.booking.findUnique.mockResolvedValue(approvedBooking);
    prismaMock.$transaction.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('serialization failure', {
        code: 'P2010',
        clientVersion: 'test',
        meta: { code: '40001' },
      }),
    );
    await expect(
      service.enqueueBooking('booking-1', adminActor),
    ).rejects.toMatchObject({ status: 409 });
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(3);
    expect(eventEmitterMock.emitAsync).not.toHaveBeenCalled();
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
    transactionMock.booking.findUnique.mockResolvedValue(approvedBooking);

    transactionMock.queueEntry.aggregate.mockResolvedValue({
      _max: {
        position: 7,
      },
    });

    transactionMock.queueEntry.create.mockResolvedValue(queueEntry);
    prismaMock.queueEntry.findMany.mockResolvedValue([queueEntry]);

    await service.enqueueBooking('booking-1', adminActor);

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

    await expect(
      service.enqueueBooking('booking-1', adminActor),
    ).resolves.toEqual({
      queueEntry: existingQueueEntry,
      currentRank: 1,
      peopleAhead: 0,
      estimatedMinutes: 0,
    });

    expect(prismaMock.$transaction).not.toHaveBeenCalled();
    expect(transactionMock.queueEntry.create).not.toHaveBeenCalled();
    expect(appGatewayMock.emitToRoom).not.toHaveBeenCalled();
    expect(appGatewayMock.emitToUser).not.toHaveBeenCalled();
    expect(eventEmitterMock.emitAsync).not.toHaveBeenCalled();
  });

  it('throws when the booking does not exist', async () => {
    prismaMock.booking.findUnique.mockResolvedValue(null);

    await expect(
      service.enqueueBooking('missing-booking', adminActor),
    ).rejects.toThrow(NotFoundException);
  });

  it('throws when the booking is not approved', async () => {
    prismaMock.booking.findUnique.mockResolvedValue({
      ...approvedBooking,
      status: 'SUBMITTED',
    });
    prismaMock.resource.findUnique.mockResolvedValue(onlineResource);

    await expect(
      service.enqueueBooking('booking-1', adminActor),
    ).rejects.toThrow(ConflictException);

    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it('throws when the resource is offline', async () => {
    prismaMock.booking.findUnique.mockResolvedValue(approvedBooking);
    prismaMock.resource.findUnique.mockResolvedValue({
      ...onlineResource,
      status: 'OFFLINE',
    });

    await expect(
      service.enqueueBooking('booking-1', adminActor),
    ).rejects.toThrow(ConflictException);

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

    await expect(
      service.getQueueSnapshot(adminActor, 'resource-1'),
    ).resolves.toEqual({
      resource: publicResource,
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

    await expect(
      service.getQueueSnapshot(adminActor, 'missing-resource'),
    ).rejects.toThrow(NotFoundException);

    expect(prismaMock.queueEntry.findMany).not.toHaveBeenCalled();
  });

  it('allows a doctor to view their assigned resource queue', async () => {
    prismaMock.resource.findUnique.mockResolvedValue({
      ...onlineResource,
      userId: 'doctor-1',
    });
    prismaMock.queueEntry.findMany.mockResolvedValue([]);

    await expect(
      service.getQueueSnapshot(assignedDoctorActor, 'resource-1'),
    ).resolves.toEqual({
      resource: publicResource,
      entries: [],
    });
  });

  it('rejects a doctor viewing another doctor resource queue', async () => {
    prismaMock.resource.findUnique.mockResolvedValue({
      id: 'resource-1',
      userId: 'doctor-1',
    });

    await expect(
      service.getQueueSnapshot(otherDoctorActor, 'resource-1'),
    ).rejects.toThrow(ForbiddenException);

    expect(prismaMock.queueEntry.findMany).not.toHaveBeenCalled();
  });

  it('rejects an unassigned doctor before changing a queue entry', async () => {
    prismaMock.queueEntry.findUnique.mockResolvedValue({
      id: 'queue-entry-1',
      resourceId: 'resource-1',
      status: 'WAITING',
    });
    prismaMock.resource.findUnique.mockResolvedValue({
      id: 'resource-1',
      userId: 'doctor-1',
    });

    await expect(
      service.callQueueEntry(otherDoctorActor, 'queue-entry-1'),
    ).rejects.toThrow(ForbiddenException);

    expect(prismaMock.queueEntry.updateMany).not.toHaveBeenCalled();
    expect(appGatewayMock.emitToRoom).not.toHaveBeenCalled();
    expect(appGatewayMock.emitToUser).not.toHaveBeenCalled();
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
      resource: publicResource,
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

    prismaMock.queueEntry.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.queueEntry.findUnique
      .mockResolvedValueOnce({
        ...waitingQueueEntry,
        booking: {
          patientId: 'patient-1',
        },
      })
      .mockResolvedValue(calledQueueEntry);
    prismaMock.booking.findUnique.mockResolvedValue(approvedBooking);
    prismaMock.resource.findUnique.mockResolvedValue({
      ...onlineResource,
      userId: 'doctor-1',
    });
    prismaMock.queueEntry.findMany.mockResolvedValue([calledQueueEntry]);

    await expect(
      service.callQueueEntry(assignedDoctorActor, 'queue-entry-1'),
    ).resolves.toEqual(calledQueueEntry);

    expect(prismaMock.queueEntry.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'queue-entry-1',
        status: 'WAITING',
      },
      data: { status: 'CALLED' },
    });

    expect(eventEmitterMock.emitAsync).toHaveBeenCalledWith('patient.called', {
      user_id: 'patient-1',
      booking_id: 'booking-1',
    });

    expect(appGatewayMock.emitToRoom).toHaveBeenCalledWith(
      'resource:resource-1',
      'queue-updated',
      snapshot,
    );
    expect(appGatewayMock.emitToUser).toHaveBeenCalledWith(
      'patient-1',
      'queue-status-updated',
      {
        bookingId: 'booking-1',
        status: 'CALLED',
        currentRank: null,
        peopleAhead: 0,
        estimatedMinutes: 0,
      },
    );
  });

  it('throws when the queue entry does not exist', async () => {
    prismaMock.queueEntry.updateMany.mockResolvedValue({ count: 0 });
    prismaMock.queueEntry.findUnique.mockResolvedValue(null);

    await expect(
      service.callQueueEntry(adminActor, 'missing-entry'),
    ).rejects.toThrow(NotFoundException);

    expect(appGatewayMock.emitToRoom).not.toHaveBeenCalled();
  });

  it('throws when the queue entry is not waiting', async () => {
    prismaMock.queueEntry.updateMany.mockResolvedValue({ count: 0 });
    prismaMock.queueEntry.findUnique.mockResolvedValue({
      id: 'queue-entry-1',
      bookingId: 'booking-1',
      resourceId: 'resource-1',
      position: 1,
      status: 'CALLED',
      enqueuedAt: new Date('2026-10-16T09:00:00.000Z'),
    });

    await expect(
      service.callQueueEntry(adminActor, 'queue-entry-1'),
    ).rejects.toThrow(ConflictException);

    expect(appGatewayMock.emitToRoom).not.toHaveBeenCalled();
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
      resource: publicResource,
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

    prismaMock.queueEntry.findUnique
      .mockResolvedValueOnce({
        ...calledQueueEntry,
        booking: {
          patientId: 'patient-1',
        },
      })
      .mockResolvedValue(inProgressQueueEntry);
    prismaMock.booking.findUnique.mockResolvedValue(approvedBooking);

    transactionMock.booking.findUnique.mockResolvedValue({
      id: 'booking-1',
      status: 'IN_QUEUE',
    });

    transactionMock.booking.update.mockResolvedValue({
      id: 'booking-1',
      status: 'IN_PROGRESS',
    });

    transactionMock.queueEntry.updateMany.mockResolvedValue({ count: 1 });
    transactionMock.queueEntry.findUnique.mockResolvedValue(
      inProgressQueueEntry,
    );

    prismaMock.resource.findUnique.mockResolvedValue(onlineResource);
    prismaMock.queueEntry.findMany.mockResolvedValue([inProgressQueueEntry]);

    await expect(
      service.startQueueEntry(adminActor, 'queue-entry-1'),
    ).resolves.toEqual(inProgressQueueEntry);

    expect(lifecycleMock.transitionInTransaction).toHaveBeenCalledWith(
      transactionMock,
      'booking-1',
      'start_consultation',
      adminActor,
      'IN_QUEUE',
    );
    expect(transactionMock.booking.update).not.toHaveBeenCalled();

    expect(transactionMock.queueEntry.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'queue-entry-1',
        status: 'CALLED',
      },
      data: { status: 'IN_PROGRESS' },
    });

    expect(eventEmitterMock.emitAsync).toHaveBeenCalledWith(
      'consultation.started',
      {
        user_id: 'patient-1',
        booking_id: 'booking-1',
      },
    );

    expect(appGatewayMock.emitToRoom).toHaveBeenCalledWith(
      'resource:resource-1',
      'queue-updated',
      snapshot,
    );
    expect(appGatewayMock.emitToUser).toHaveBeenCalledWith(
      'patient-1',
      'queue-status-updated',
      {
        bookingId: 'booking-1',
        status: 'IN_PROGRESS',
        currentRank: null,
        peopleAhead: 0,
        estimatedMinutes: 0,
      },
    );
  });

  it('rejects a concurrent start after another request claimed the entry', async () => {
    prismaMock.queueEntry.findUnique.mockResolvedValue({
      id: 'queue-entry-1',
      bookingId: 'booking-1',
      resourceId: 'resource-1',
      position: 1,
      status: 'CALLED',
      enqueuedAt: new Date('2026-10-16T09:00:00.000Z'),
    });
    transactionMock.queueEntry.updateMany.mockResolvedValue({ count: 0 });
    transactionMock.queueEntry.findUnique.mockResolvedValue({
      id: 'queue-entry-1',
      status: 'IN_PROGRESS',
    });

    await expect(
      service.startQueueEntry(adminActor, 'queue-entry-1'),
    ).rejects.toThrow(ConflictException);

    expect(transactionMock.booking.findUnique).not.toHaveBeenCalled();
    expect(appGatewayMock.emitToRoom).not.toHaveBeenCalled();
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

    const remainingQueueEntry = {
      id: 'queue-entry-2',
      bookingId: 'booking-2',
      resourceId: 'resource-1',
      position: 2,
      status: 'WAITING',
      enqueuedAt: new Date('2026-10-16T09:05:00.000Z'),
      resource: {
        avgServiceMin: onlineResource.avgServiceMin,
      },
    };

    const snapshot = {
      resource: publicResource,
      entries: [
        {
          id: 'queue-entry-2',
          bookingId: 'booking-2',
          position: 2,
          currentRank: 1,
          peopleAhead: 0,
          status: 'WAITING',
          enqueuedAt: remainingQueueEntry.enqueuedAt,
          estimatedMinutes: 0,
        },
      ],
    };

    prismaMock.queueEntry.findUnique
      .mockResolvedValueOnce({
        ...inProgressQueueEntry,
        booking: {
          patientId: 'patient-1',
        },
      })
      .mockResolvedValueOnce(completedQueueEntry)
      .mockResolvedValueOnce(remainingQueueEntry);

    prismaMock.booking.findUnique
      .mockResolvedValueOnce({
        id: 'booking-1',
        patientId: 'patient-1',
      })
      .mockResolvedValueOnce({
        id: 'booking-1',
        patientId: 'patient-1',
      })
      .mockResolvedValueOnce({
        id: 'booking-2',
        patientId: 'patient-2',
      })
      .mockResolvedValueOnce({
        id: 'booking-2',
        patientId: 'patient-2',
      });

    transactionMock.booking.findUnique.mockResolvedValue({
      id: 'booking-1',
      status: 'IN_PROGRESS',
    });

    transactionMock.booking.update.mockResolvedValue({
      id: 'booking-1',
      status: 'DONE',
    });

    transactionMock.queueEntry.updateMany.mockResolvedValue({ count: 1 });
    transactionMock.queueEntry.findUnique.mockResolvedValue(
      completedQueueEntry,
    );

    prismaMock.resource.findUnique.mockResolvedValue(onlineResource);
    prismaMock.queueEntry.findMany
      .mockResolvedValueOnce([remainingQueueEntry])
      .mockResolvedValueOnce([{ bookingId: 'booking-2' }]);
    prismaMock.queueEntry.count.mockResolvedValue(0);

    await expect(
      service.completeQueueEntry(adminActor, 'queue-entry-1'),
    ).resolves.toEqual(completedQueueEntry);

    expect(lifecycleMock.transitionInTransaction).toHaveBeenCalledWith(
      transactionMock,
      'booking-1',
      'complete',
      adminActor,
      'IN_PROGRESS',
    );
    expect(transactionMock.booking.update).not.toHaveBeenCalled();

    expect(transactionMock.queueEntry.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'queue-entry-1',
        status: 'IN_PROGRESS',
      },
      data: { status: 'DONE' },
    });

    expect(eventEmitterMock.emitAsync).toHaveBeenCalledWith(
      'consultation.completed',
      {
        user_id: 'patient-1',
        booking_id: 'booking-1',
      },
    );

    expect(appGatewayMock.emitToRoom).toHaveBeenCalledWith(
      'resource:resource-1',
      'queue-updated',
      snapshot,
    );
    expect(appGatewayMock.emitToUser).toHaveBeenNthCalledWith(
      1,
      'patient-1',
      'queue-status-updated',
      {
        bookingId: 'booking-1',
        status: 'DONE',
        currentRank: null,
        peopleAhead: 0,
        estimatedMinutes: 0,
      },
    );
    expect(appGatewayMock.emitToUser).toHaveBeenNthCalledWith(
      2,
      'patient-2',
      'queue-status-updated',
      {
        bookingId: 'booking-2',
        status: 'WAITING',
        currentRank: 1,
        peopleAhead: 0,
        estimatedMinutes: 0,
      },
    );
  });

  it('rejects a concurrent completion after another request claimed the entry', async () => {
    prismaMock.queueEntry.findUnique.mockResolvedValue({
      id: 'queue-entry-1',
      bookingId: 'booking-1',
      resourceId: 'resource-1',
      position: 1,
      status: 'IN_PROGRESS',
      enqueuedAt: new Date('2026-10-16T09:00:00.000Z'),
    });
    transactionMock.queueEntry.updateMany.mockResolvedValue({ count: 0 });
    transactionMock.queueEntry.findUnique.mockResolvedValue({
      id: 'queue-entry-1',
      status: 'DONE',
    });

    await expect(
      service.completeQueueEntry(adminActor, 'queue-entry-1'),
    ).rejects.toThrow(ConflictException);

    expect(transactionMock.booking.findUnique).not.toHaveBeenCalled();
    expect(appGatewayMock.emitToRoom).not.toHaveBeenCalled();
  });

  it('throws when the queue entry to complete does not exist', async () => {
    prismaMock.queueEntry.findUnique.mockResolvedValue(null);

    await expect(
      service.completeQueueEntry(adminActor, 'missing-entry'),
    ).rejects.toThrow(NotFoundException);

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

    await expect(
      service.completeQueueEntry(adminActor, 'queue-entry-1'),
    ).rejects.toThrow(ConflictException);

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
    transactionMock.queueEntry.updateMany.mockResolvedValue({ count: 1 });

    await expect(
      service.completeQueueEntry(adminActor, 'queue-entry-1'),
    ).rejects.toThrow(ConflictException);

    expect(transactionMock.booking.update).not.toHaveBeenCalled();
    expect(appGatewayMock.emitToRoom).not.toHaveBeenCalled();
  });

  it('returns NOT_CHECKED_IN when the patient owns the booking but has no queue entry', async () => {
    prismaMock.booking.findUnique.mockResolvedValue({
      id: 'booking-1',
      patientId: 'patient-1',
    });
    prismaMock.queueEntry.findUnique.mockResolvedValue(null);

    await expect(
      service.getPatientQueueStatus('patient-1', 'booking-1'),
    ).resolves.toEqual({
      bookingId: 'booking-1',
      status: 'NOT_CHECKED_IN',
      currentRank: null,
      peopleAhead: null,
      estimatedMinutes: null,
    });
  });

  it('returns the current rank and estimated wait for a waiting patient', async () => {
    prismaMock.booking.findUnique.mockResolvedValue({
      id: 'booking-1',
      patientId: 'patient-1',
    });
    prismaMock.queueEntry.findUnique.mockResolvedValue({
      id: 'queue-entry-1',
      bookingId: 'booking-1',
      resourceId: 'resource-1',
      position: 7,
      status: 'WAITING',
      resource: {
        avgServiceMin: 12,
      },
    });
    prismaMock.queueEntry.count.mockResolvedValue(2);

    await expect(
      service.getPatientQueueStatus('patient-1', 'booking-1'),
    ).resolves.toEqual({
      bookingId: 'booking-1',
      status: 'WAITING',
      currentRank: 3,
      peopleAhead: 2,
      estimatedMinutes: 24,
    });

    expect(prismaMock.queueEntry.count).toHaveBeenCalledWith({
      where: {
        resourceId: 'resource-1',
        position: {
          lt: 7,
        },
        status: {
          in: ['WAITING', 'CALLED', 'IN_PROGRESS'],
        },
      },
    });
  });

  it('returns no waiting rank after the patient has been called', async () => {
    prismaMock.booking.findUnique.mockResolvedValue({
      id: 'booking-1',
      patientId: 'patient-1',
    });
    prismaMock.queueEntry.findUnique.mockResolvedValue({
      id: 'queue-entry-1',
      bookingId: 'booking-1',
      resourceId: 'resource-1',
      position: 7,
      status: 'CALLED',
      resource: {
        avgServiceMin: 12,
      },
    });

    await expect(
      service.getPatientQueueStatus('patient-1', 'booking-1'),
    ).resolves.toEqual({
      bookingId: 'booking-1',
      status: 'CALLED',
      currentRank: null,
      peopleAhead: 0,
      estimatedMinutes: 0,
    });

    expect(prismaMock.queueEntry.count).not.toHaveBeenCalled();
  });

  it('does not return queue status when the booking does not exist', async () => {
    prismaMock.booking.findUnique.mockResolvedValue(null);

    await expect(
      service.getPatientQueueStatus('patient-1', 'missing-booking'),
    ).rejects.toThrow(NotFoundException);

    expect(prismaMock.queueEntry.findUnique).not.toHaveBeenCalled();
  });

  it('does not reveal queue status for another patient booking', async () => {
    prismaMock.booking.findUnique.mockResolvedValue({
      id: 'booking-1',
      patientId: 'another-patient',
    });

    await expect(
      service.getPatientQueueStatus('patient-1', 'booking-1'),
    ).rejects.toThrow(NotFoundException);

    expect(prismaMock.queueEntry.findUnique).not.toHaveBeenCalled();
  });
});
