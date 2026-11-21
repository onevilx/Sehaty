import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PrismaService } from '../prisma/prisma.service';
import { AppGateway } from '../gateway/app.gateway';

/** Invalidation only: metrics are always fetched through the authorized REST API. */
@Injectable()
export class AnalyticsUpdatesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AnalyticsUpdatesService.name);
  private timer?: ReturnType<typeof setTimeout>;
  private readonly changed = (event: string | string[]) => {
    const name = Array.isArray(event) ? event.join('.') : event;
    if (
      /^(booking|patient|consultation|queue)\./.test(name) ||
      name === 'platform.mutation'
    ) {
      this.invalidate();
    }
  };

  constructor(
    private readonly events: EventEmitter2,
    private readonly prisma: PrismaService,
    private readonly gateway: AppGateway,
  ) {}

  onModuleInit() {
    this.events.onAny(this.changed);
  }
  onModuleDestroy() {
    this.events.offAny(this.changed);
    if (this.timer) clearTimeout(this.timer);
  }

  invalidate() {
    // Coalesce bursts (e.g. a queue reorder) instead of broadcasting per row.
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      void this.publish().catch(() =>
        this.logger.error('Analytics invalidation failed'),
      );
    }, 100);
    this.timer.unref();
  }

  async publish() {
    // Match AdminOverviewService's CURRENT grant and clinic membership, not JWT roles.
    const admins = await this.prisma.user.findMany({
      where: {
        clinicMemberships: {
          some: { clinicId: 'clinic-main', staffRole: 'ADMIN' },
        },
        userRoles: {
          some: {
            role: {
              name: 'admin',
              rolePermissions: {
                some: { permission: { action: 'read', resource: 'analytics' } },
              },
            },
          },
        },
      },
      select: { id: true },
    });
    for (const admin of admins)
      this.gateway.emitToUser(admin.id, 'analytics.updated', {});
  }
}
