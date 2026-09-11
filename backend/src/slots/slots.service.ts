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
  async hold(id: string, userId: string) {
    const holdToken = randomBytes(32).toString('hex');
    const holdExpiresAt = new Date(Date.now() + HOLD_DURATION_MS);
    const result = await this.prisma.slot.updateMany({
      where: {
        id,
        status: 'AVAILABLE',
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

  async book(id: string) {
    const result = await this.prisma.slot.updateMany({
      where: { id, status: 'HELD' },
      data: { status: 'BOOKED' },
    });

    if (result.count === 0) {
      throw new ConflictException('Slot must be held befor booking');
    }
    return { id, status: 'BOOKED' };
  }
}
