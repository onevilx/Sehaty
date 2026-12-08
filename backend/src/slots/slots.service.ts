import {
  ConflictException,
  Injectable,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { randomBytes } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { DateTime } from 'luxon';
import { calculateWeeklySlots } from '../slot-generation/slot-calculator';

const HOLD_DURATION_MS = 5 * 60 * 1000;

@Injectable()
export class SlotsService {
  constructor(private prisma: PrismaService) {}

  private async recoverExpiredHold(
    tx: Prisma.TransactionClient,
    id: string,
    now: Date,
  ) {
    await tx.slot.updateMany({
      where: {
        id,
        status: 'HELD',
        holdExpiresAt: {
          lte: now,
        },
      },
      data: {
        status: 'AVAILABLE',
        heldByUserId: null,
        holdToken: null,
        holdExpiresAt: null,
      },
    });
  }

  async hold(id: string, userId: string) {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const now = new Date();
          await this.recoverExpiredHold(tx, id, now);
          await this.ensureSlotMatchesSchedule(tx, id, now);

          const claimNow = new Date();
          const holdToken = randomBytes(32).toString('hex');
          const holdExpiresAt = new Date(claimNow.getTime() + HOLD_DURATION_MS);
          const result = await tx.slot.updateMany({
            where: {
              id,
              status: 'AVAILABLE',
              startAt: {
                gt: claimNow,
              },
              resource: {
                status: 'ONLINE',
              },
              bookings: {
                none: {
                  status: {
                    notIn: ['REJECTED', 'CANCELLED'],
                  },
                },
              },
            },
            data: {
              status: 'HELD',
              heldByUserId: userId,
              holdToken,
              holdExpiresAt,
            },
          });
          if (result.count === 0) {
            throw new ConflictException('Slot is no longer available');
          }
          return { id, status: 'HELD', holdToken, holdExpiresAt };
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      ) {
        throw new UnauthorizedException(
          'Account no longer exists. Please sign in again',
        );
      }
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      ) {
        throw new ConflictException(
          'Availability changed. Refresh slots and retry',
        );
      }
      throw error;
    }
  }

  async release(id: string, userId: string, holdToken: string) {
    const result = await this.prisma.slot.updateMany({
      where: {
        id,
        status: 'HELD',
        heldByUserId: userId,
        holdToken,
      },
      data: {
        status: 'AVAILABLE',
        heldByUserId: null,
        holdToken: null,
        holdExpiresAt: null,
      },
    });

    if (result.count === 0) {
      throw new ForbiddenException('You cannot release this slot');
    }
    return { id, status: 'AVAILABLE' };
  }

  private async loadSlotForHold(tx: Prisma.TransactionClient, id: string) {
    const slot = await tx.slot.findUnique({
      where: { id },
      select: {
        startAt: true,
        endAt: true,
        resource: {
          select: {
            avgServiceMin: true,
            clinic: {
              select: {
                timezone: true,
              },
            },
            schedules: {
              select: {
                dayOfWeek: true,
                startTime: true,
                endTime: true,
              },
            },
          },
        },
      },
    });
    if (!slot) {
      throw new ConflictException('Slot is no longer available');
    }

    return slot;
  }

  private async ensureSlotMatchesSchedule(
    tx: Prisma.TransactionClient,
    id: string,
    now: Date,
  ) {
    const slot = await this.loadSlotForHold(tx, id);
    const timezone = slot.resource.clinic.timezone;
    const localStart = DateTime.fromJSDate(slot.startAt, { zone: timezone });

    if (!localStart.isValid) {
      throw new ConflictException('Invalid clinic timezone or slot date');
    }

    const weekStart = localStart.startOf('week').toFormat('yyyy-MM-dd');
    const desiredSlots = calculateWeeklySlots(
      weekStart,
      slot.resource.schedules,
      slot.resource.avgServiceMin,
      timezone,
      now,
    );

    const matches = desiredSlots.some(
      (desired) =>
        desired.startAt.getTime() === slot.startAt.getTime() &&
        desired.endAt.getTime() === slot.endAt.getTime(),
    );

    if (!matches) {
      throw new ConflictException(
        'Slot no longer matches the current schedule',
      );
    }
  }

  async confirmForBooking(
    tx: Prisma.TransactionClient,
    slotId: string,
    resourceId: string,
    userId: string,
    holdToken: string,
  ) {
    if (!tx || !resourceId) {
      throw new ConflictException(
        'Booking transaction and resource are required',
      );
    }

    const now = new Date();
    const result = await tx.slot.updateMany({
      where: {
        id: slotId,
        resourceId,
        status: 'HELD',
        heldByUserId: userId,
        holdToken,
        holdExpiresAt: {
          gt: now,
        },
        startAt: {
          gt: now,
        },
        resource: {
          status: 'ONLINE',
        },
      },
      data: {
        status: 'BOOKED',
        heldByUserId: null,
        holdToken: null,
        holdExpiresAt: null,
      },
    });

    if (result.count === 0) {
      throw new ConflictException('Slot cannot be booked');
    }
    return { id: slotId, status: 'BOOKED' };
  }

  async restoreForBooking(tx: Prisma.TransactionClient, bookingId: string) {
    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      select: {
        slotId: true,
        resourceId: true,
        status: true,
      },
    });

    if (!booking) {
      throw new ConflictException('Booking not found');
    }
    if (!['REJECTED', 'CANCELLED'].includes(booking.status)) {
      throw new ConflictException(
        'Booking must be rejected or cancelled before restoring its slot',
      );
    }
    if (!booking.slotId) {
      return { slotId: null, restored: false };
    }

    const result = await tx.slot.updateMany({
      where: {
        id: booking.slotId,
        resourceId: booking.resourceId,
        status: 'BOOKED',
        startAt: { gt: new Date() },
        bookings: {
          none: {
            status: {
              notIn: ['REJECTED', 'CANCELLED'],
            },
          },
        },
      },
      data: {
        status: 'AVAILABLE',
        heldByUserId: null,
        holdToken: null,
        holdExpiresAt: null,
      },
    });

    return {
      slotId: booking.slotId,
      restored: result.count === 1,
    };
  }
}
