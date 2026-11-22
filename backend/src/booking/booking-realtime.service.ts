import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { BookingUpdatesService } from '../gateway/booking-updates.service';
import { BOOKING_UPDATED_EVENT } from './booking-events';
import type { BookingUpdatedEvent } from './booking-events';

@Injectable()
export class BookingRealtimeService {
  private readonly logger = new Logger(BookingRealtimeService.name);

  constructor(private readonly updates: BookingUpdatesService) {}

  @OnEvent(BOOKING_UPDATED_EVENT)
  async handleBookingUpdated(event: BookingUpdatedEvent) {
    try {
      // One current-state recipient policy and permission-checked wire event for
      // Patient, Reception and Doctor. Never trust routing fields in the event.
      await this.updates.changed(event);
    } catch (error) {
      this.logger.error(
        `Failed to broadcast booking update for ${event.booking_id}`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }
}
