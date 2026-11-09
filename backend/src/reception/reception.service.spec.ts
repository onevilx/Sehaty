import { ReceptionService } from './reception.service';

describe('ReceptionService Booking integration', () => {
  const actor = { userId: 'staff-id', roles: ['receptionist'] };
  const lifecycle = { transition: jest.fn() };
  const staff = { list: jest.fn(), getForStaff: jest.fn() };
  let service: ReceptionService;
  beforeEach(() => {
    jest.resetAllMocks();
    service = new ReceptionService(lifecycle as never, staff as never);
  });

  it.each([
    ['start_review', 'SUBMITTED'],
    ['approve', 'IN_REVIEW'],
    ['reject', 'IN_REVIEW'],
  ] as const)(
    'delegates %s with authenticated actor and expected state',
    async (action, expected) => {
      const booking = { id: 'booking-id', status: 'result' };
      lifecycle.transition.mockResolvedValue({ booking });
      await expect(
        service.reviewAction('booking-id', { action }, actor),
      ).resolves.toEqual({ booking, action, reason: null });
      expect(lifecycle.transition).toHaveBeenCalledWith(
        'booking-id',
        action,
        actor,
        expected,
        undefined,
      );
    },
  );

  it('returns the first scoped review booking or null', async () => {
    staff.list
      .mockResolvedValueOnce({ items: [{ id: 'first' }] })
      .mockResolvedValueOnce({ items: [] });
    expect(await service.getNextBookingForReview(actor)).toEqual({
      id: 'first',
    });
    expect(await service.getNextBookingForReview(actor)).toBeNull();
    expect(staff.list).toHaveBeenCalledWith(actor.userId, {
      status: ['SUBMITTED', 'IN_REVIEW'],
      page: 1,
      pageSize: 1,
    });
  });

  it('uses scoped Booking detail without exposing the full staff response', async () => {
    staff.getForStaff.mockResolvedValue({
      booking: { id: 'booking-id' },
      documents: [],
    });
    expect(await service.getBookingById('booking-id', actor)).toEqual({
      id: 'booking-id',
    });
    expect(staff.getForStaff).toHaveBeenCalledWith('booking-id', actor);
  });

  it('propagates a failed lifecycle action without returning success', async () => {
    const error = new Error('transaction failed');
    lifecycle.transition.mockRejectedValue(error);
    await expect(
      service.reviewAction('booking-id', { action: 'reject' }, actor),
    ).rejects.toBe(error);
  });
});
