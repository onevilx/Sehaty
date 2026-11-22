import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { AppGateway } from '../gateway/app.gateway';
import { PrismaService } from '../prisma/prisma.service';
import { BOOKING_UPDATED_EVENT } from './booking-events';
import type { BookingUpdatedEvent } from './booking-events';

@Injectable()
export class BookingRealtimeService {
  private readonly logger = new Logger(BookingRealtimeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: AppGateway,
  ) {}

  @OnEvent(BOOKING_UPDATED_EVENT)
  async handleBookingUpdated(event: BookingUpdatedEvent) {
    try {
      const resource = await this.prisma.resource.findUnique({
        where: { id: event.resource_id },
        select: { clinicId: true },
      });

      if (!resource) return;

      const staff = await this.prisma.clinicMember.findMany({
        where: {
          clinicId: resource.clinicId,
          staffRole: { in: ['RECEPTIONIST', 'ADMIN'] },
        },
        select: { userId: true },
      });

      const payload = {
        bookingId: event.booking_id,
        resourceId: event.resource_id,
        status: event.status,
      };

      const recipients = new Set([
        event.patient_id,
        ...staff.map((member) => member.userId),
      ]);

      for (const userId of recipients) {
        this.gateway.emitToUser(userId, 'booking-updated', payload);
      }
    } catch (error) {
      this.logger.error(
        `Failed to broadcast booking update for ${event.booking_id}`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }
}
