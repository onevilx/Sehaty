// import { Injectable, HttpStatus } from '@nestjs/common';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SlotsService } from '../slots/slots.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import { Prisma } from '@prisma/client';
import { BookingReasonDto } from './dto/booking-reason.dto';
import { lockPatientBooking } from './booking-lock';
import { BookingActor } from './booking-actor';
import { BookingStaffService } from './booking-staff.service';
import {
  BookingLifecycleService,
  LifecycleEvent,
} from './booking-lifecycle.service';

@Injectable()
export class BookingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly slotsService: SlotsService,
    private readonly staff: BookingStaffService,
    private readonly lifecycle: BookingLifecycleService,
  ) {}

  getForStaff(bookingId: string, actor: BookingActor) {
    return this.staff.getForStaff(bookingId, actor);
  }

  transitionInTransaction(
    tx: Prisma.TransactionClient,
    bookingId: string,
    event: LifecycleEvent,
    actor: BookingActor,
    expectedStatus?: string,
    reason?: string,
  ) {
    return this.lifecycle.transitionInTransaction(
      tx,
      bookingId,
      event,
      actor,
      expectedStatus,
      reason,
    );
  }

  async create(patientId: string, dto: CreateBookingDto) {
    const resource = await this.prisma.resource.findUnique({
      where: { id: dto.resourceId },
      select: { id: true, type: true },
    });
    if (!resource) throw new NotFoundException('Resource not found');
    const type = resource.type === 'DOCTOR' ? 'consultation' : 'machine';
    if (dto.type !== type)
      throw new BadRequestException(
        'Booking type does not match resource type',
      );
    return this.prisma.booking.create({
      data: {
        patientId,
        resourceId: dto.resourceId,
        type: dto.type,
        ...(dto.reason !== undefined ? { reason: dto.reason } : {}),
        status: 'DRAFT',
        slotId: null,
      },
    });
  }

  async updateReason(id: string, patientId: string, dto: BookingReasonDto) {
    if (dto.reason === undefined)
      throw new BadRequestException('Provide reason to update the booking');
    return this.prisma.$transaction(async (tx) => {
      await lockPatientBooking(tx, id, patientId);
      const booking = await tx.booking.findFirst({ where: { id, patientId } });
      if (!booking) throw new NotFoundException('Booking not found');
      if (booking.status !== 'DRAFT')
        throw new ConflictException(
          'Only draft booking information can be edited',
        );
      const updated = await tx.booking.updateMany({
        where: { id, patientId, status: 'DRAFT' },
        data: { reason: dto.reason },
      });
      if (updated.count !== 1)
        throw new ConflictException('Booking state changed');
      return tx.booking.findUniqueOrThrow({
        where: { id },
        include: { slot: { select: { startAt: true, endAt: true } } },
      });
    });
  }

  findMine(patientId: string) {
    return this.prisma.booking.findMany({
      where: { patientId },
      include: { slot: { select: { startAt: true, endAt: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  /*
  async: Use when you need to do something with the result before sending
  it back (e.g., checking if it exists, throwing custom exceptions,
  mapping data, or running multiple sequential queries).
*/
  async findOneForPatient(id: string, patientId: string) {
    const booking = await this.prisma.booking.findFirst({
      where: { id, patientId },
      include: { slot: { select: { startAt: true, endAt: true } } },
    });

    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    return booking;
  }
}
