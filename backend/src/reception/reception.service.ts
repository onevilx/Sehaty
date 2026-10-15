import { Injectable, ConflictException, NotFoundException, } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BookingFsmService, BookingEvent, BookingStatus, InvalidTransitionError, } from './booking-fsm.service';
import {ReviewActionDto} from './dto/review-action.dto';

@Injectable()
export class ReceptionService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly bookingFsm: BookingFsmService,
    ){}

    async reviewAction(bookingId: string, dto: ReviewActionDto) {
        const booking = await this.prisma.booking.findUnique({
            where: {id: bookingId},
            select: {
                status: true,
                id: true,
                patientId: true,
                resourceId: true,
                createdAt: true,
            },
        });

        if(!booking) {
            throw new NotFoundException(`Booking with id ${bookingId} not found`);
        }

        const event = dto.action as BookingEvent;
        try{
            const nextState = this.bookingFsm.transition({
                id: booking.id,
                status: booking.status as BookingStatus,
            }, event,
        );

        const updatedBooking = await this.prisma.booking.update({
            where: {id: booking.id},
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

        return {
            booking: updatedBooking,
            action: dto.action,
            reason: dto.reason ?? null,
        };
        
    } catch (error) {
        if(error instanceof InvalidTransitionError) {
            throw new ConflictException(error.message);
        }
        throw error;
    }
    }


    async getNextBookingForReview() {
        const booking = await this.prisma.booking.findFirst({
            where: {
                status: 'IN_REVIEW',
            },
            orderBy: {
                createdAt: 'asc',
            },
        });
        
        return booking;
    }


    async getBookingById(bookingId: string) {
        const booking = await this.prisma.booking.findUnique({
            where: {id: bookingId},
            select: {
                id: true,
                status: true,
                patientId: true,
                resourceId: true,
                createdAt: true,
            },
        });

        if(!booking) {
            throw new NotFoundException(`Booking with id ${bookingId} not found`);
        }

        return booking;
    }
}
