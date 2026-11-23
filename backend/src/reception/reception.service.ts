import { Injectable } from '@nestjs/common';
import { BookingActor } from '../booking/booking-actor';
import { BookingLifecycleService } from '../booking/booking-lifecycle.service';
import { BookingStaffService } from '../booking/booking-staff.service';
import { ReviewActionDto } from './dto/review-action.dto';

@Injectable()
export class ReceptionService {
  constructor(
    private readonly lifecycle: BookingLifecycleService,
    private readonly staff: BookingStaffService,
  ) {}

  async reviewAction(
    bookingId: string,
    dto: ReviewActionDto,
    actor: BookingActor,
  ) {
    const result = await this.lifecycle.transition(
      bookingId,
      dto.action,
      actor,
      dto.action === 'start_review' ? 'SUBMITTED' : 'IN_REVIEW',
      dto.reason,
    );
    // Repeated rejections return the saved explanation, never a new unsaved one.
    return {
      booking: result.booking,
      action: dto.action,
      reason:
        dto.action === 'reject'
          ? (result.booking.rejectionReason ?? null)
          : (dto.reason ?? null),
    };
  }

  async getNextBookingForReview(actor: BookingActor) {
    const page = await this.staff.list(actor.userId, {
      status: ['SUBMITTED', 'IN_REVIEW'],
      page: 1,
      pageSize: 1,
    });
    return page.items[0] ?? null;
  }

  async getBookingById(bookingId: string, actor: BookingActor) {
    const result = await this.staff.getForStaff(bookingId, actor);
    return result.booking;
  }
}
