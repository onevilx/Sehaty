import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BookingFsmService } from './booking-fsm.service';
import { BookingStatus } from './booking-fsm.service';

@Injectable()
export class QueueService {
  /*
    1. Find the booking by ID, including its resource.
2. Throw 404 if it does not exist.
3. If its status is already IN_QUEUE, return the existing QueueEntry.
4. If it is not APPROVED, throw 409 Conflict.
5. Verify the resource status is ONLINE; otherwise throw 409.
6. Start a database transaction.
7. Count current WAITING queue entries for that resource.
8. Use the FSM with "check_in" to obtain IN_QUEUE.
9. Update booking status to IN_QUEUE.
10. Create QueueEntry at position count + 1.
11. Return entry, position, and ETA:
    position × resource.avgServiceMin. 
    */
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

      return existingQueueEntry;
    }

    if (booking.status !== 'APPROVED') {
      throw new ConflictException(
        `Booking with id ${bookingId} is not approved and cannot be enqueued`,
      );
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

    if (resource.status !== 'ONLINE') {
      throw new ConflictException(
        `Resource with id ${booking.resourceId} is not online and cannot accept bookings`,
      );
    }

    // Transaction goes here.

    const res = await this.prisma.$transaction(async (tx) => {
      const waitingCount = await tx.queueEntry.count({
        where: {
          resourceId: booking.resourceId,
          status: 'WAITING',
        },
      });
      const position = waitingCount + 1;

      const newBookingStatus = this.bookingFsm.transition(
        {
          id: booking.id,
          status: booking.status as BookingStatus,
        },
        'check_in',
      );
      await tx.booking.update({
        where: { id: booking.id },
        data: {
          status: newBookingStatus.status,
        },
      });
      const queueEntry = await tx.queueEntry.create({
        data: {
          bookingId: booking.id,
          resourceId: resource.id,
          position,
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

      return queueEntry;
    });
    const estimatedMinutes = (res.position - 1) * resource.avgServiceMin;
    return {
      queueEntry: res,
      estimatedMinutes,
    };
  }
}
