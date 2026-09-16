import {
  ConflictException,
  Injectable,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { randomBytes } from 'node:crypto';

const HOLD_DURATION_MS = 5 * 60 * 1000;

@Injectable()
export class SlotsService {
  constructor(private prisma: PrismaService) {}

  private async recoverExpiredHold(id: string, now: Date) {
    await this.prisma.slot.updateMany({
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
    const now = new Date();
    await this.recoverExpiredHold(id, now);
    const holdToken = randomBytes(32).toString('hex');
    const holdExpiresAt = new Date(now.getTime() + HOLD_DURATION_MS);
    const result = await this.prisma.slot.updateMany({
      where: {
        id,
        status: 'AVAILABLE',
        startAt: {
          gt: now,
        },
        resource: {
          status: 'ONLINE',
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

  async book(id: string, userId: string, holdToken: string) {
    const now = new Date();
    const result = await this.prisma.slot.updateMany({
      where: {
        id,
        status: 'HELD',
        heldByUserId: userId,
        holdToken,
        holdExpiresAt: {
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
    return { id, status: 'BOOKED' };
  }
}
