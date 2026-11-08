import { ConflictException, NotFoundException } from '@nestjs/common';
import { BookingFsmService } from './booking-fsm.service';
import { ReceptionService } from './reception.service';

describe('ReceptionService', () => {
  let service: ReceptionService;

  const prismaMock = {
    booking: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  };

  const eventEmitterMock = {
    emit: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    service = new ReceptionService(
      prismaMock as never,
      new BookingFsmService(),
      eventEmitterMock as never,
    );
  });

  it('returns the oldest submitted or in-review booking', async () => {
    const booking = {
      id: 'booking-1',
      patientId: 'patient-1',
      resourceId: 'resource-1',
      status: 'SUBMITTED',
      createdAt: new Date('2026-10-01T09:00:00.000Z'),
    };

    prismaMock.booking.findFirst.mockResolvedValue(booking);

    await expect(service.getNextBookingForReview()).resolves.toEqual(booking);

    expect(prismaMock.booking.findFirst).toHaveBeenCalledWith({
      where: {
        status: {
          in: ['SUBMITTED', 'IN_REVIEW'],
        },
      },
      orderBy: {
        createdAt: 'asc',
      },
    });
  });

  it('returns a booking by its id', async () => {
    const booking = {
      id: 'booking-1',
      status: 'IN_REVIEW',
      patientId: 'patient-1',
      resourceId: 'resource-1',
      createdAt: new Date('2026-10-01T09:00:00.000Z'),
    };

    prismaMock.booking.findUnique.mockResolvedValue(booking);

    await expect(service.getBookingById('booking-1')).resolves.toEqual(booking);

    expect(prismaMock.booking.findUnique).toHaveBeenCalledWith({
      where: { id: 'booking-1' },
      select: {
        id: true,
        status: true,
        patientId: true,
        resourceId: true,
        createdAt: true,
      },
    });
  });

  it('throws when the requested review booking does not exist', async () => {
    prismaMock.booking.findUnique.mockResolvedValue(null);

    await expect(service.getBookingById('missing-booking')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('returns null when no booking is waiting for review', async () => {
    prismaMock.booking.findFirst.mockResolvedValue(null);

    await expect(service.getNextBookingForReview()).resolves.toBeNull();
  });

  it('approves a booking in review', async () => {
    const booking = {
      id: 'booking-1',
      patientId: 'patient-1',
      resourceId: 'resource-1',
      status: 'IN_REVIEW',
      createdAt: new Date('2026-10-01T09:00:00.000Z'),
    };

    const updatedBooking = {
      ...booking,
      status: 'APPROVED',
    };

    prismaMock.booking.findUnique.mockResolvedValue(booking);
    prismaMock.booking.update.mockResolvedValue(updatedBooking);

    await expect(
      service.reviewAction('booking-1', { action: 'approve' }),
    ).resolves.toEqual({
      booking: updatedBooking,
      action: 'approve',
      reason: null,
    });

    expect(prismaMock.booking.update).toHaveBeenCalledWith({
      where: { id: 'booking-1' },
      data: { status: 'APPROVED' },
      select: {
        id: true,
        status: true,
        patientId: true,
        resourceId: true,
        createdAt: true,
      },
    });
    expect(eventEmitterMock.emit).toHaveBeenCalledTimes(1);
    expect(eventEmitterMock.emit).toHaveBeenCalledWith('booking.approved', {
      user_id: 'patient-1',
      booking_id: 'booking-1',
    });
  });

  it('rejects a booking and emits the rejection reason', async () => {
    const booking = {
      id: 'booking-1',
      patientId: 'patient-1',
      resourceId: 'resource-1',
      status: 'IN_REVIEW',
      createdAt: new Date('2026-10-01T09:00:00.000Z'),
    };

    const updatedBooking = {
      ...booking,
      status: 'REJECTED',
    };

    prismaMock.booking.findUnique.mockResolvedValue(booking);
    prismaMock.booking.update.mockResolvedValue(updatedBooking);

    await expect(
      service.reviewAction('booking-1', {
        action: 'reject',
        reason: 'Missing required document',
      }),
    ).resolves.toEqual({
      booking: updatedBooking,
      action: 'reject',
      reason: 'Missing required document',
    });

    expect(eventEmitterMock.emit).toHaveBeenCalledTimes(1);
    expect(eventEmitterMock.emit).toHaveBeenCalledWith('booking.rejected', {
      user_id: 'patient-1',
      booking_id: 'booking-1',
      reason: 'Missing required document',
    });
  });

  it('rejects an invalid booking transition', async () => {
    prismaMock.booking.findUnique.mockResolvedValue({
      id: 'booking-1',
      patientId: 'patient-1',
      resourceId: 'resource-1',
      status: 'APPROVED',
      createdAt: new Date(),
    });

    await expect(
      service.reviewAction('booking-1', { action: 'approve' }),
    ).rejects.toThrow(ConflictException);

    expect(prismaMock.booking.update).not.toHaveBeenCalled();
    expect(eventEmitterMock.emit).not.toHaveBeenCalled();
  });

  it('rejects an action for an unknown booking', async () => {
    prismaMock.booking.findUnique.mockResolvedValue(null);

    await expect(
      service.reviewAction('missing-booking', { action: 'approve' }),
    ).rejects.toThrow(NotFoundException);

    expect(prismaMock.booking.update).not.toHaveBeenCalled();
    expect(eventEmitterMock.emit).not.toHaveBeenCalled();
  });
  it('starts a review for a submitted booking', async () => {
    const booking = {
      id: 'booking-1',
      patientId: 'patient-1',
      resourceId: 'resource-1',
      status: 'SUBMITTED',
      createdAt: new Date('2026-10-01T09:00:00.000Z'),
    };

    const updatedBooking = {
      ...booking,
      status: 'IN_REVIEW',
    };

    prismaMock.booking.findUnique.mockResolvedValue(booking);
    prismaMock.booking.update.mockResolvedValue(updatedBooking);

    await expect(
      service.reviewAction('booking-1', { action: 'start_review' }),
    ).resolves.toEqual({
      booking: updatedBooking,
      action: 'start_review',
      reason: null,
    });

    expect(prismaMock.booking.update).toHaveBeenCalledWith({
      where: { id: 'booking-1' },
      data: { status: 'IN_REVIEW' },
      select: {
        id: true,
        status: true,
        patientId: true,
        resourceId: true,
        createdAt: true,
      },
    });
    expect(eventEmitterMock.emit).not.toHaveBeenCalled();
  });
});
