import {
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ChatService } from './chat.service';

describe('ChatService', () => {
  let service: ChatService;

  const prismaMock = {
    booking: {
      findUnique: jest.fn(),
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();

    service = new ChatService(prismaMock as never);
  });

  it('allows a patient to access their own booking', async () => {
    prismaMock.booking.findUnique.mockResolvedValue({
      id: 'booking-1',
      patientId: 'patient-1',
    });

    await expect(
      service.assertCanAccessBooking(
        { userId: 'patient-1', roles: ['patient'] },
        'booking-1',
      ),
    ).resolves.toEqual({
      id: 'booking-1',
      patientId: 'patient-1',
    });
  });

  it('denies a patient access to another patient booking', async () => {
    prismaMock.booking.findUnique.mockResolvedValue({
      id: 'booking-1',
      patientId: 'patient-1',
    });

    await expect(
      service.assertCanAccessBooking(
        { userId: 'patient-2', roles: ['patient'] },
        'booking-1',
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it.each(['receptionist', 'admin'])(
    'allows a %s to access a booking chat',
    async (role) => {
      prismaMock.booking.findUnique.mockResolvedValue({
        id: 'booking-1',
        patientId: 'patient-1',
      });

      await expect(
        service.assertCanAccessBooking(
          { userId: 'staff-1', roles: [role] },
          'booking-1',
        ),
      ).resolves.toEqual({
        id: 'booking-1',
        patientId: 'patient-1',
      });
    },
  );

  it('rejects access when the booking does not exist', async () => {
    prismaMock.booking.findUnique.mockResolvedValue(null);

    await expect(
      service.assertCanAccessBooking(
        { userId: 'patient-1', roles: ['patient'] },
        'missing-booking',
      ),
    ).rejects.toThrow(NotFoundException);
  });
});