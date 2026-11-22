import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Booking, Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';
import { RequirementsService } from '../documents/requirements.service';
import { PrismaService } from '../prisma/prisma.service';
import { SlotsService } from '../slots/slots.service';
import { lockPatientBooking } from './booking-lock';
import { AttachBookingHoldDto } from './dto/attach-booking-hold.dto';
import { BOOKING_UPDATED_EVENT } from './booking-events';

@Injectable()
export class BookingSubmissionService {
  private readonly logger = new Logger(BookingSubmissionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly slots: SlotsService,
    private readonly requirements: RequirementsService,
    private readonly events: EventEmitter2,
  ) {}

  async submit(
    bookingId: string,
    patientId: string,
    dto: AttachBookingHoldDto,
  ) {
    const tokenHash = createHash('sha256').update(dto.holdToken).digest('hex');
    let result: { booking: Booking; newlySubmitted: boolean };
    try {
      result = await this.prisma.$transaction(async (tx) => {
        await lockPatientBooking(tx, bookingId, patientId);
        const booking = await tx.booking.findFirst({
          where: { id: bookingId, patientId },
        });
        if (!booking) throw new NotFoundException('Booking not found');
        const binding = await tx.bookingHold.findUnique({
          where: { bookingId },
        });
        if (
          !binding ||
          binding.slotId !== dto.slotId ||
          binding.tokenHash !== tokenHash
        ) {
          throw new ConflictException(
            'Hold is not associated with this booking',
          );
        }

        // A committed replay must be recognized before checking a cleared/expired hold.
        if (booking.status !== 'DRAFT') {
          if (booking.slotId === dto.slotId)
            return { booking, newlySubmitted: false };
          throw new ConflictException(
            'Booking cannot be submitted in its current state',
          );
        }
        if (booking.slotId || binding.expiresAt <= new Date()) {
          throw new ConflictException('A new valid hold is required');
        }
        const slot = await tx.slot.findUnique({
          where: { id: dto.slotId },
          include: { resource: true },
        });
        if (
          !slot ||
          slot.resourceId !== booking.resourceId ||
          booking.type !==
            (slot.resource.type === 'DOCTOR' ? 'consultation' : 'machine')
        ) {
          throw new ConflictException(
            'Slot resource/type does not match the booking',
          );
        }
        const documents = await tx.document.findMany({
          where: { bookingId, status: 'UPLOADED', deleting: false },
          select: { docType: true },
        });
        const missing = this.requirements.getMissing(
          booking.type,
          documents.map((d) => d.docType),
        );
        if (missing.length) {
          throw new BadRequestException({
            message: 'Required documents are missing',
            missing,
          });
        }
        await this.slots.confirmForBooking(
          tx,
          dto.slotId,
          booking.resourceId,
          patientId,
          dto.holdToken,
        );
        const updated = await tx.booking.updateMany({
          where: { id: bookingId, patientId, status: 'DRAFT', slotId: null },
          data: { status: 'SUBMITTED', slotId: dto.slotId },
        });
        if (updated.count !== 1)
          throw new ConflictException('Booking state changed');
        const submitted = await tx.booking.findUniqueOrThrow({
          where: { id: bookingId },
        });
        return { booking: submitted, newlySubmitted: true };
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2034', 'P2002'].includes(error.code)
      ) {
        throw new ConflictException(
          'Booking changed; read its current state before retrying',
        );
      }
      throw error;
    }
    if (result.newlySubmitted) {
      try {
        await this.events.emitAsync('booking.submitted', {
          user_id: result.booking.patientId,
          booking_id: result.booking.id,
        });
      } catch {
        // Notification failure cannot turn a committed reservation into a failed Submit.
        this.logger.error(
          `Submission committed but event delivery failed for booking ${result.booking.id}`,
        );
      }
      try {
        await this.events.emitAsync(BOOKING_UPDATED_EVENT, {
          booking_id: result.booking.id,
          patient_id: result.booking.patientId,
          resource_id: result.booking.resourceId,
          status: result.booking.status,
        });
      } catch {
        this.logger.error(
          `Submission committed but realtime delivery failed for booking ${result.booking.id}`,
        );
      }
    }
    return result.booking;
  }
}
