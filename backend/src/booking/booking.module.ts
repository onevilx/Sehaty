import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { SlotsModule } from '../slots/slots.module';
import { BookingController } from './booking.controller';
import { BookingService } from './booking.service';
import { BookingHoldsService } from './booking-holds.service';

@Module({
  imports: [AuthModule, PrismaModule, SlotsModule],
  controllers: [BookingController],
  providers: [BookingService, BookingHoldsService],
})
export class BookingModule {}
