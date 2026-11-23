import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Booking, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SlotsService } from '../slots/slots.service';
import {
  BookingEvent,
  BookingFsmService,
  BookingStatus,
  InvalidTransitionError,
} from '../reception/booking-fsm.service';
import { BLOCKING_DOCUMENT_STATUSES } from '../documents/document-review.constants';
import { lockBooking } from './booking-lock';
import { BookingActor } from './booking-actor';
import { BookingAccessService } from './booking-access.service';
import { BOOKING_UPDATED_EVENT, BookingUpdatedEvent } from './booking-events';

export type LifecycleEvent = Exclude<BookingEvent, 'submit'>;
/** Routing context for notification consumers, derived from the locked booking. */
export interface BookingCancelledEvent {
  user_id: string;
  booking_id: string;
  resource_id: string;
  slot_id: string | null;
  previous_status: string;
}
export type PendingBookingEvent =
  | {
      name: typeof BOOKING_UPDATED_EVENT;
      payload: BookingUpdatedEvent;
    }
  | {
      name: 'booking.approved' | 'booking.rejected';
      payload: { user_id: string; booking_id: string };
    }
  | { name: 'booking.cancelled'; payload: BookingCancelledEvent };
export interface BookingTransitionResult {
  booking: Pick<
    Booking,
    | 'id'
    | 'patientId'
    | 'resourceId'
    | 'slotId'
    | 'type'
    | 'reason'
    | 'rejectionReason'
    | 'status'
    | 'createdAt'
  >;
  changed: boolean;
  events: PendingBookingEvent[];
  restoration?: { slotId: string | null; restored: boolean };
}

@Injectable()
export class BookingLifecycleService {
  private readonly logger = new Logger(BookingLifecycleService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly slots: SlotsService,
    private readonly fsm: BookingFsmService,
    private readonly access: BookingAccessService,
    private readonly emitter: EventEmitter2,
  ) {}

  // Queue operations must call this in THEIR tx and update QueueEntry there.
  // This method never emits events: only the outer transaction owner may do so.
  async transitionInTransaction(
    tx: Prisma.TransactionClient,
    bookingId: string,
    event: LifecycleEvent,
    actor: BookingActor,
    expectedStatus?: string,
    reason?: string,
  ): Promise<BookingTransitionResult> {
    if (
      !tx ||
      (event as string) === 'submit' ||
      !this.fsm.transitions.some((t) => t.event === event)
    ) {
      throw new BadRequestException(
        'A transaction and supported lifecycle action are required',
      );
    }
    await lockBooking(tx, bookingId);
    const booking = await tx.booking.findUniqueOrThrow({
      where: { id: bookingId },
    });
    const ownerCancellation =
      event === 'cancel' &&
      actor.roles.includes('patient') &&
      booking.patientId === actor.userId;
    if (!ownerCancellation) {
      const scope = await this.access.getForStaff(tx, bookingId, actor);
      if (['start_consultation', 'complete'].includes(event)) {
        if (
          !scope.doctor &&
          !(scope.reception && actor.roles.includes('admin'))
        ) {
          throw new NotFoundException('Booking not found');
        }
      } else if (!scope.reception) {
        throw new NotFoundException('Booking not found');
      }
    }
    const target = this.fsm.transitions.find((t) => t.event === event)?.to;
    if (booking.status === target)
      return { booking: this.summary(booking), changed: false, events: [] };
    if (expectedStatus && booking.status !== expectedStatus)
      throw new ConflictException('Booking state changed');
    let next;
    try {
      next = this.fsm.transition(
        { id: booking.id, status: booking.status as BookingStatus },
        event,
      );
    } catch (error) {
      if (error instanceof InvalidTransitionError)
        throw new ConflictException(error.message);
      throw error;
    }
    if (event === 'approve') {
      const rejectedDocument = await tx.document.findFirst({
        where: {
          bookingId,
          status: { in: BLOCKING_DOCUMENT_STATUSES },
          deleting: false,
        },
        select: { id: true },
      });
      if (rejectedDocument) {
        throw new ConflictException(
          'Resolve document corrections before approving the booking',
        );
      }
    }
    if (ownerCancellation) {
      if (booking.slotId) {
        const slot = await tx.slot.findUnique({
          where: { id: booking.slotId },
          select: { startAt: true, resourceId: true },
        });
        if (!slot || slot.resourceId !== booking.resourceId) {
          throw new ConflictException('Appointment slot is unavailable');
        }
        if (slot.startAt.getTime() - Date.now() <= 20 * 60 * 1000) {
          throw new ConflictException(
            'Cancellation requires more than 20 minutes before the appointment starts',
          );
        }
      } else if (booking.status !== 'DRAFT') {
        throw new ConflictException('Appointment slot is unavailable');
      }
    }
    if (['check_in', 'start_consultation', 'complete'].includes(event)) {
      const queueStatus =
        event === 'check_in'
          ? 'WAITING'
          : event === 'start_consultation'
            ? 'IN_PROGRESS'
            : 'DONE';
      const entry = await tx.queueEntry.findFirst({
        where: {
          bookingId,
          resourceId: booking.resourceId,
          status: queueStatus,
        },
      });
      if (!entry)
        throw new ConflictException(
          'Matching QueueEntry must be written in this same transaction first',
        );
    }
    // Save the private explanation in the same conditional write as rejection.
    // Access, idempotency and state checks above must run before this write.
    let rejectionReason: string | null = null;
    if (event === 'reject' && reason !== undefined) {
      if (typeof reason !== 'string')
        throw new BadRequestException('Invalid rejection explanation');
      rejectionReason = reason.trim();
      if (rejectionReason.length < 3 || rejectionReason.length > 1000)
        throw new BadRequestException(
          'Rejection explanation must contain 3 to 1000 characters',
        );
    }
    const update = await tx.booking.updateMany({
      where: { id: bookingId, status: booking.status },
      data: {
        status: next.status,
        ...(event === 'reject' ? { rejectionReason } : {}),
      },
    });
    if (update.count !== 1)
      throw new ConflictException('Booking state changed');
    const updated = await tx.booking.findUniqueOrThrow({
      where: { id: bookingId },
    });
    const result: BookingTransitionResult = {
      booking: this.summary(updated),
      changed: true,
      events: [
        {
          name: BOOKING_UPDATED_EVENT,
          payload: {
            booking_id: updated.id,
            patient_id: updated.patientId,
            resource_id: updated.resourceId,
            status: updated.status,
            previous_status: booking.status,
          },
        },
      ],
    };
    if (event === 'reject' || event === 'cancel')
      result.restoration = await this.slots.restoreForBooking(tx, bookingId);
    if (event === 'approve' || event === 'reject') {
      result.events.push({
        name: event === 'approve' ? 'booking.approved' : 'booking.rejected',
        payload: { user_id: booking.patientId, booking_id: bookingId },
      });
    }
    if (event === 'cancel') {
      result.events.push({
        name: 'booking.cancelled',
        payload: {
          user_id: booking.patientId,
          booking_id: bookingId,
          resource_id: booking.resourceId,
          slot_id: booking.slotId,
          previous_status: booking.status,
        },
      });
    }
    return result;
  }

  async transition(
    bookingId: string,
    event: Exclude<
      LifecycleEvent,
      'check_in' | 'start_consultation' | 'complete'
    >,
    actor: BookingActor,
    expectedStatus: string,
    reason?: string,
  ) {
    if (!['start_review', 'approve', 'reject', 'cancel'].includes(event)) {
      throw new BadRequestException(
        'Queue transitions require the shared transaction interface',
      );
    }
    const result = await this.prisma.$transaction((tx) =>
      this.transitionInTransaction(
        tx,
        bookingId,
        event,
        actor,
        expectedStatus,
        reason,
      ),
    );
    await this.emitAfterCommit(result.events);
    return {
      booking: result.booking,
      ...(result.restoration ? { restoration: result.restoration } : {}),
    };
  }

  async emitAfterCommit(events: readonly PendingBookingEvent[]) {
    for (const event of events) {
      try {
        await this.emitter.emitAsync(event.name, event.payload);
      } catch {
        this.logger.error(
          `Booking committed but event delivery failed: ${event.name}, ${event.payload.booking_id}`,
        );
      }
    }
  }

  private summary(booking: Booking) {
    return {
      id: booking.id,
      patientId: booking.patientId,
      resourceId: booking.resourceId,
      slotId: booking.slotId,
      type: booking.type,
      reason: booking.reason,
      rejectionReason: booking.rejectionReason,
      status: booking.status,
      createdAt: booking.createdAt,
    };
  }
}
