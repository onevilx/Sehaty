import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PrismaService } from '../prisma/prisma.service';
import {
  BookingFsmService,
  BookingEvent,
  BookingStatus,
  InvalidTransitionError,
} from './booking-fsm.service';
import { ReviewActionDto } from './dto/review-action.dto';

@Injectable()
export class ReceptionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bookingFsm: BookingFsmService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async reviewAction(bookingId: string, dto: ReviewActionDto) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      select: {
        status: true,
        id: true,
        patientId: true,
        resourceId: true,
        createdAt: true,
      },
    });

    if (!booking) {
      throw new NotFoundException(`Booking with id ${bookingId} not found`);
    }

    const event = dto.action as BookingEvent;
    try {
      const nextState = this.bookingFsm.transition(
        {
          id: booking.id,
          status: booking.status as BookingStatus,
        },
        event,
      );

      const updatedBooking = await this.prisma.booking.update({
        where: { id: booking.id },
        data: {
          status: nextState.status,
        },
        select: {
          id: true,
          status: true,
          patientId: true,
          resourceId: true,
          createdAt: true,
        },
      });

      if (updatedBooking.status === 'APPROVED') {
        this.eventEmitter.emit('booking.approved', {
          user_id: updatedBooking.patientId,
          booking_id: updatedBooking.id,
        });
      }

      if (updatedBooking.status === 'REJECTED') {
        this.eventEmitter.emit('booking.rejected', {
          user_id: updatedBooking.patientId,
          booking_id: updatedBooking.id,
          reason: dto.reason ?? null,
        });
      }

      return {
        booking: updatedBooking,
        action: dto.action,
        reason: dto.reason ?? null,
      };
    } catch (error) {
      if (error instanceof InvalidTransitionError) {
        throw new ConflictException(error.message);
      }
      throw error;
    }
  }

  async getNextBookingForReview() {
    const booking = await this.prisma.booking.findFirst({
      where: {
        status: {
          in: ['SUBMITTED', 'IN_REVIEW'],
        },
      },
      orderBy: {
        createdAt: 'asc',
      },
    });

    return booking;
  }

  async getBookingById(bookingId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      select: {
        id: true,
        status: true,
        patientId: true,
        resourceId: true,
        createdAt: true,
      },
    });

    if (!booking) {
      throw new NotFoundException(`Booking with id ${bookingId} not found`);
    }

    return booking;
  }
}
