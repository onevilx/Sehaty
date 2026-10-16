import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BookingFsmService } from './booking-fsm.service';
import { BookingStatus } from './booking-fsm.service';
import { ROLES_KEY } from 'src/auth/decorators/roles.decorator';

@Injectable()
export class QueueService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bookingFsm: BookingFsmService,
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

    return {
      queueEntry,
      estimatedMinutes: (queueEntry.position - 1) * resource.avgServiceMin,
    };
  }
}
