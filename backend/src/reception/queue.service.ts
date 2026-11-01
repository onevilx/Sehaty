import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BookingFsmService } from './booking-fsm.service';
import { BookingStatus } from './booking-fsm.service';
import { AppGateway } from '../gateway/app.gateway';

@Injectable()
export class QueueService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bookingFsm: BookingFsmService,
    private readonly appGateway: AppGateway,
  ) {}

  async enqueueBooking(bookingId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      select: {
        id: true,
        status: true,
        patientId: true,
        resourceId: true,
      },
    });

    if (!booking) {
      throw new NotFoundException(`Booking with id ${bookingId} not found`);
    }

    const resource = await this.prisma.resource.findUnique({
      where: { id: booking.resourceId },
      select: {
        id: true,
        status: true,
        avgServiceMin: true,
      },
    });

    if (!resource) {
      throw new NotFoundException(
        `Resource with id ${booking.resourceId} not found`,
      );
    }

    if (booking.status === 'IN_QUEUE') {
      const existingQueueEntry = await this.prisma.queueEntry.findFirst({
        where: {
          bookingId,
          status: {
            in: ['WAITING', 'CALLED', 'IN_PROGRESS'],
          },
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

      if (!existingQueueEntry) {
        throw new ConflictException(
          'Booking is marked as queued but has no active queue entry',
        );
      }

      return {
        queueEntry: existingQueueEntry,
        estimatedMinutes:
          (existingQueueEntry.position - 1) * resource.avgServiceMin,
      };
    }

    if (booking.status !== 'APPROVED') {
      throw new ConflictException(
        `Booking with id ${bookingId} is not approved and cannot be enqueued`,
      );
    }

    if (resource.status !== 'ONLINE') {
      throw new ConflictException(
        `Resource with id ${booking.resourceId} is not online and cannot accept bookings`,
      );
    }

    const queueEntry = await this.prisma.$transaction(async (tx) => {
      const waitingCount = await tx.queueEntry.count({
        where: {
          resourceId: booking.resourceId,
          status: 'WAITING',
        },
      });

      const nextState = this.bookingFsm.transition(
        {
          id: booking.id,
          status: booking.status as BookingStatus,
        },
        'check_in',
      );

      await tx.booking.update({
        where: { id: booking.id },
        data: { status: nextState.status },
      });

      return tx.queueEntry.create({
        data: {
          bookingId: booking.id,
          resourceId: resource.id,
          position: waitingCount + 1,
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
    const snapshot = await this.getQueueSnapshot(resource.id);
    this.appGateway.emitToRoom(
      `resource:${resource.id}`,
      `queue-updated`,
      snapshot,
    );

    return {
      queueEntry,
      estimatedMinutes: (queueEntry.position - 1) * resource.avgServiceMin,
    };
  }

  async getQueueSnapshot(resourceId: string) {
    const resource = await this.prisma.resource.findUnique({
      where: { id: resourceId },
      select: {
        id: true,
        name: true,
        status: true,
        avgServiceMin: true,
      },
    });
    if (!resource) {
      throw new NotFoundException(`Resource with id ${resourceId} not found`);
    }

    const queueEntries = await this.prisma.queueEntry.findMany({
      where: {
        resourceId,
        status: {
          in: ['WAITING', 'CALLED', 'IN_PROGRESS'],
        },
      },
      orderBy: {
        position: 'asc',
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
    return {
      resource: {
        id: resource.id,
        name: resource.name,
        status: resource.status,
        avgServiceMin: resource.avgServiceMin,
      },
      entries: queueEntries.map((entry) => ({
        id: entry.id,
        bookingId: entry.bookingId,
        position: entry.position,
        status: entry.status,
        enqueuedAt: entry.enqueuedAt,
        estimatedMinutes: (entry.position - 1) * resource.avgServiceMin,
      })),
    };
  }

  async callQueueEntry(entryId: string) {
    const queueEntry = await this.prisma.queueEntry.findUnique({
      where: { id: entryId },
      select: {
        id: true,
        bookingId: true,
        resourceId: true,
        position: true,
        status: true,
        enqueuedAt: true,
      },
    });
    if (!queueEntry) {
      throw new NotFoundException(`Booking with ${entryId} not found!!`);
    }
    if (queueEntry.status !== 'WAITING') {
      throw new ConflictException(
        `Queue entry ${entryId} is not waiting and cannot be called`,
      );
    }
    const updatedQueueEntry = await this.prisma.queueEntry.update({
      where: { id: queueEntry.id },
      data: {
        status: 'CALLED',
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
    const snapshot = await this.getQueueSnapshot(updatedQueueEntry.resourceId);

    this.appGateway.emitToRoom(
      `resource:${updatedQueueEntry.resourceId}`,
      'queue-updated',
      snapshot,
    );

    return updatedQueueEntry;
  }
  async startQueueEntry(entryId: string) {
    const queueEntry = await this.prisma.queueEntry.findUnique({
      where: { id: entryId },
      select: {
        id: true,
        bookingId: true,
        resourceId: true,
        status: true,
        position: true,
        enqueuedAt: true,
      },
    });

    if (!queueEntry) {
      throw new NotFoundException(`Queue entry ${entryId} not found`);
    }

    if (queueEntry.status !== 'CALLED') {
      throw new ConflictException(
        `Queue entry ${entryId} must be CALLED before starting`,
      );
    }

    const updatedQueueEntry = await this.prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { id: queueEntry.bookingId },
        select: {
          id: true,
          status: true,
        },
      });

      if (!booking) {
        throw new NotFoundException(
          `Booking ${queueEntry.bookingId} for this queue entry was not found`,
        );
      }

      if (booking.status !== 'IN_QUEUE') {
        throw new ConflictException(
          `Booking ${booking.id} must be IN_QUEUE before starting`,
        );
      }

      const nextState = this.bookingFsm.transition(
        {
          id: booking.id,
          status: booking.status as BookingStatus,
        },
        'start_consultation',
      );

      await tx.booking.update({
        where: { id: booking.id },
        data: {
          status: nextState.status,
        },
      });

      return tx.queueEntry.update({
        where: { id: queueEntry.id },
        data: {
          status: 'IN_PROGRESS',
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

    const snapshot = await this.getQueueSnapshot(updatedQueueEntry.resourceId);

    this.appGateway.emitToRoom(
      `resource:${updatedQueueEntry.resourceId}`,
      'queue-updated',
      snapshot,
    );

    return updatedQueueEntry;
  }

  async completeQueueEntry(entryId: string) {
    const queueEntry = await this.prisma.queueEntry.findUnique({
      where: { id: entryId },
      select: {
        id: true,
        bookingId: true,
        resourceId: true,
        position: true,
        status: true,
        enqueuedAt: true,
      },
    });

    if (!queueEntry) {
      throw new NotFoundException(`Queue entry ${entryId} not found`);
    }

    if (queueEntry.status !== 'IN_PROGRESS') {
      throw new ConflictException(
        `Queue entry ${entryId} must be IN_PROGRESS before completion`,
      );
    }

    const updatedQueueEntry = await this.prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: {
          id: queueEntry.bookingId,
        },
        select: {
          id: true,
          status: true,
        },
      });

      if (!booking) {
        throw new NotFoundException(
          `Booking ${queueEntry.bookingId} for this queue entry was not found`,
        );
      }

      if (booking.status !== 'IN_PROGRESS') {
        throw new ConflictException(
          `Booking ${booking.id} must be IN_PROGRESS before completion`,
        );
      }

      const nextState = this.bookingFsm.transition(
        {
          id: booking.id,
          status: booking.status as BookingStatus,
        },
        'complete',
      );
      await tx.booking.update({
        where: { id: booking.id },
        data: { status: nextState.status },
      });
      return tx.queueEntry.update({
        where: { id: queueEntry.id },
        data: {
          status: 'DONE',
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

    const snapshot = await this.getQueueSnapshot(updatedQueueEntry.resourceId);

    this.appGateway.emitToRoom(
      `resource:${updatedQueueEntry.resourceId}`,
      'queue-updated',
      snapshot,
    );

    return updatedQueueEntry;
  }
}
