// import { Injectable, HttpStatus } from '@nestjs/common';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SlotsService } from '../slots/slots.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import { Prisma } from '@prisma/client';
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
  ) {
    return this.lifecycle.transitionInTransaction(
      tx,
      bookingId,
      event,
      actor,
      expectedStatus,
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
        status: 'DRAFT',
        slotId: null,
      },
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
