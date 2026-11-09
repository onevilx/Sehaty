import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Booking, BookingHold, Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AttachBookingHoldDto } from './dto/attach-booking-hold.dto';

/*
  The Slot ID identifies the time slot, not the specific reservation.
  If the previous hold expires and someone else holds the same slot, the slotId remains the same, but the holdToken changes.
  Therefore, we need a way to verify that the BookingHold still refers to the same hold and not a new one.
*/
const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');

@Injectable()
export class BookingHoldsService {
  constructor(private readonly prisma: PrismaService) {}

  private async isActive(
    tx: Prisma.TransactionClient,
    binding: BookingHold,
    patientId: string,
  ) {
    const slot = await tx.slot.findUnique({
      where: { id: binding.slotId },
      include: { resource: true },
    });
    const now = new Date();
    return Boolean(
      slot &&
      slot.status === 'HELD' &&
      slot.heldByUserId === patientId &&
      slot.holdToken &&
      hashToken(slot.holdToken) === binding.tokenHash &&
      slot.holdExpiresAt &&
      slot.holdExpiresAt > now &&
      binding.expiresAt > now &&
      slot.startAt > now &&
      slot.resource.status === 'ONLINE',
    );
  }

  async attach(
    patientId: string,
    dto: AttachBookingHoldDto,
    bookingId?: string,
  ) {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          let booking = bookingId
            ? await tx.booking.findFirst({
                where: { id: bookingId, patientId },
              })
            : null;
          if (bookingId && !booking) {
            throw new NotFoundException('Booking not found');
          }
          if (booking && (booking.status !== 'DRAFT' || booking.slotId)) {
            throw new ConflictException(
              'Only an unsubmitted draft can use a hold',
            );
          }

          const slot = await tx.slot.findUnique({
            where: { id: dto.slotId },
            include: { resource: true },
          });
          const now = new Date();
          if (
            !slot ||
            slot.status !== 'HELD' ||
            slot.heldByUserId !== patientId ||
            slot.holdToken !== dto.holdToken ||
            !slot.holdExpiresAt ||
            slot.holdExpiresAt <= now ||
            slot.startAt <= now ||
            slot.resource.status !== 'ONLINE'
          ) {
            throw new ConflictException('A valid owned slot hold is required');
          }
          const type =
            slot.resource.type === 'DOCTOR' ? 'consultation' : 'machine';
          if (
            booking &&
            (booking.resourceId !== slot.resourceId || booking.type !== type)
          ) {
            throw new ConflictException(
              'Hold does not match the draft resource and type',
            );
          }

          const tokenHash = hashToken(dto.holdToken);
          const existing = await tx.bookingHold.findUnique({
            where: { slotId: slot.id },
            include: { booking: true },
          });
          if (existing?.tokenHash === tokenHash) {
            if (
              existing.booking.patientId !== patientId ||
              existing.booking.status !== 'DRAFT' ||
              existing.booking.slotId ||
              existing.booking.resourceId !== slot.resourceId ||
              existing.booking.type !== type ||
              (bookingId && existing.bookingId !== bookingId)
            ) {
              throw new ConflictException(
                'Hold is already associated with another draft',
              );
            }
            const { booking: existingBooking, ...binding } = existing;
            return this.response(existingBooking, binding);
          }

          if (booking) {
            const previous = await tx.bookingHold.findUnique({
              where: { bookingId: booking.id },
            });
            if (previous && (await this.isActive(tx, previous, patientId))) {
              throw new ConflictException(
                'Release the current hold before changing time',
              );
            }
          }

          // The supplied live token supersedes stale association for this slot.
          // Never delete the old Booking or its documents.
          if (existing) {
            await tx.bookingHold.delete({
              where: { bookingId: existing.bookingId },
            });
          }
          booking ??= await tx.booking.create({
            data: {
              patientId,
              resourceId: slot.resourceId,
              type,
              status: 'DRAFT',
              slotId: null,
            },
          });
          const binding = await tx.bookingHold.upsert({
            where: { bookingId: booking.id },
            create: {
              bookingId: booking.id,
              slotId: slot.id,
              tokenHash,
              expiresAt: slot.holdExpiresAt,
            },
            update: {
              slotId: slot.id,
              tokenHash,
              expiresAt: slot.holdExpiresAt,
            },
          });
          return this.response(booking, binding);
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2002', 'P2034'].includes(error.code)
      ) {
        throw new ConflictException(
          'Hold association changed; refresh the draft and retry',
        );
      }
      throw error;
    }
  }

  async getForPatient(bookingId: string, patientId: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const booking = await tx.booking.findFirst({
          where: { id: bookingId, patientId },
        });
        if (!booking) throw new NotFoundException('Booking not found');
        const binding = await tx.bookingHold.findUnique({
          where: { bookingId },
        });
        const serverNow = new Date();
        if (!binding) return { bookingId, status: 'NONE', serverNow };
        const active =
          booking.status === 'DRAFT' &&
          !booking.slotId &&
          (await this.isActive(tx, binding, patientId));
        return {
          bookingId,
          slotId: binding.slotId,
          holdExpiresAt: binding.expiresAt,
          serverNow,
          status: active
            ? 'ACTIVE'
            : binding.expiresAt <= serverNow
              ? 'EXPIRED'
              : 'INACTIVE',
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  private response(booking: Booking, binding: BookingHold) {
    return {
      booking,
      hold: {
        slotId: binding.slotId,
        holdExpiresAt: binding.expiresAt,
        serverNow: new Date(),
        status: 'ACTIVE',
      },
    };
  }
}
