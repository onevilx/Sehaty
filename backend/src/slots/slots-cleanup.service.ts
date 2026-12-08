import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SlotsCleanupService {
  private readonly logger = new Logger(SlotsCleanupService.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async recoverExpiredHolds() {
    const result = await this.prisma.slot.updateMany({
      where: {
        status: 'HELD',
        holdExpiresAt: {
          lte: new Date(),
        },
      },
      data: {
        status: 'AVAILABLE',
        heldByUserId: null,
        holdToken: null,
        holdExpiresAt: null,
      },
    });

    if (result.count > 0) {
      this.logger.log(`Recovered ${result.count} expired slot hold(s)`);
    }
  }
}
