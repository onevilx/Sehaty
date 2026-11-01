// import { Injectable, HttpStatus } from '@nestjs/common';
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SlotsService } from '../slots/slots.service';
import { CreateBookingDto } from './dto/create-booking.dto';

@Injectable()
export class BookingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly slotsService: SlotsService,
  ) {}

  create(patientId: string, dto: CreateBookingDto) {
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
    });

    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    return booking;
  }
}
