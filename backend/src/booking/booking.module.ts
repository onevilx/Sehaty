import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { SlotsModule } from '../slots/slots.module';
import { BookingController } from './booking.controller';
import { BookingService } from './booking.service';
import { BookingHoldsService } from './booking-holds.service';
import { DocumentsModule } from '../documents/documents.module';
import { BookingSubmissionService } from './booking-submission.service';
import { BookingStaffService } from './booking-staff.service';

@Module({
  imports: [AuthModule, PrismaModule, SlotsModule, DocumentsModule],
  controllers: [BookingController],
  providers: [
    BookingService,
    BookingHoldsService,
    BookingSubmissionService,
    BookingStaffService,
  ],
})
export class BookingModule {}
