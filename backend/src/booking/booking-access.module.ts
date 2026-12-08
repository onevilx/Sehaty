import { Module } from '@nestjs/common';
import { BookingAccessService } from './booking-access.service';

@Module({ providers: [BookingAccessService], exports: [BookingAccessService] })
export class BookingAccessModule {}
