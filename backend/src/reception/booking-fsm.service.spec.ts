import { Test, TestingModule } from '@nestjs/testing';
import {
  BookingEvent,
  BookingFsmService,
  BookingStatus,
  InvalidTransitionError,
} from './booking-fsm.service';

describe('BookingFsmService', () => {
  let service: BookingFsmService;

  const statuses: BookingStatus[] = [
    'DRAFT',
    'SUBMITTED',
    'IN_REVIEW',
    'APPROVED',
    'REJECTED',
    'CANCELLED',
    'IN_QUEUE',
    'IN_PROGRESS',
    'DONE',
  ];

  const events: BookingEvent[] = [
    'submit',
    'start_review',
    'approve',
    'reject',
    'cancel',
    'check_in',
    'start_consultation',
    'complete',
  ];

  const validTransitions: Array<{
    from: BookingStatus;
    event: BookingEvent;
    to: BookingStatus;
  }> = [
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

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [BookingFsmService],
    }).compile();

    service = module.get<BookingFsmService>(BookingFsmService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it.each(validTransitions)(
    'moves $from to $to when event is $event',
    ({ from, event, to }) => {
      expect(service.transition({ id: 'booking-1', status: from }, event)).toEqual(
        {
          id: 'booking-1',
          status: to,
        },
      );
    },
  );

  it('rejects every transition not declared in the table', () => {
    const validPairs = new Set(
      validTransitions.map(({ from, event }) => `${from}:${event}`),
    );

    for (const status of statuses) {
      for (const event of events) {
        if (validPairs.has(`${status}:${event}`)) {
          continue;
        }

        expect(() =>
          service.transition({ id: 'booking-1', status }, event),
        ).toThrow(InvalidTransitionError);
      }
    }
  });

  it('returns allowed events for a status', () => {
    expect(service.allowedEvents('IN_REVIEW')).toEqual([
      'approve',
      'reject',
      'cancel',
    ]);
  });

  it('checks whether a transition is allowed', () => {
    expect(service.canTransition('APPROVED', 'check_in')).toBe(true);
    expect(service.canTransition('APPROVED', 'approve')).toBe(false);
  });
});
