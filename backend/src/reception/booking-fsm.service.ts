import { Injectable } from '@nestjs/common';

export type BookingStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'IN_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'IN_QUEUE'
  | 'IN_PROGRESS'
  | 'DONE';

export type BookingEvent =
  | 'submit'
  | 'start_review'
  | 'approve'
  | 'reject'
  | 'cancel'
  | 'check_in'
  | 'start_consultation'
  | 'complete';

export interface BookingState {
  id: string;
  status: BookingStatus;
}

export interface BookingTransition {
  from: BookingStatus;
  event: BookingEvent;
  to: BookingStatus;
}

export class InvalidTransitionError extends Error {
  constructor(
    readonly bookingId: string,
    readonly from: BookingStatus,
    readonly event: BookingEvent,
  ) {
    super(
      `Cannot apply event "${event}" to booking "${bookingId}" while it is "${from}"`,
    );
    this.name = 'InvalidTransitionError';
  }
}



const TRANSITIONS: readonly BookingTransition[] = [
  { from: 'DRAFT', event: 'submit', to: 'SUBMITTED' },
  { from: 'SUBMITTED', event: 'start_review', to: 'IN_REVIEW' },
  { from: 'IN_REVIEW', event: 'approve', to: 'APPROVED' },
  { from: 'IN_REVIEW', event: 'reject', to: 'REJECTED' },
  { from: 'APPROVED', event: 'check_in', to: 'IN_QUEUE' },
  { from: 'IN_QUEUE', event: 'start_consultation', to: 'IN_PROGRESS' },
  { from: 'IN_PROGRESS', event: 'complete', to: 'DONE' },
  { from: 'DRAFT', event: 'cancel', to: 'CANCELLED' },
  { from: 'SUBMITTED', event: 'cancel', to: 'CANCELLED' },
  { from: 'IN_REVIEW', event: 'cancel', to: 'CANCELLED' },
  { from: 'APPROVED', event: 'cancel', to: 'CANCELLED' },
];

@Injectable()
export class BookingFsmService {
  readonly transitions = TRANSITIONS;

  transition(booking: BookingState, event: BookingEvent): BookingState {
    const transition = this.findTransition(booking.status, event);

    if (!transition) {
      throw new InvalidTransitionError(booking.id, booking.status, event);
    }

    return {
      ...booking,
      status: transition.to,
    };
  }

  canTransition(status: BookingStatus, event: BookingEvent): boolean {
    return this.findTransition(status, event) !== undefined;
  }

  allowedEvents(status: BookingStatus): BookingEvent[] {
    return this.transitions
      .filter((transition) => transition.from === status)
      .map((transition) => transition.event);
  }

  private findTransition(
    status: BookingStatus,
    event: BookingEvent,
  ): BookingTransition | undefined {
    return this.transitions.find(
      (transition) => transition.from === status && transition.event === event,
    );
  }
}
