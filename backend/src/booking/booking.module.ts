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
import { BookingAccessModule } from './booking-access.module';
import { BookingLifecycleService } from './booking-lifecycle.service';
import { BookingFsmService } from '../reception/booking-fsm.service';
import { BookingRealtimeService } from './booking-realtime.service';

@Module({
  imports: [
    AuthModule,
    PrismaModule,
    SlotsModule,
    DocumentsModule,
    BookingAccessModule,
  ],
  controllers: [BookingController],
  providers: [
    BookingService,
    BookingHoldsService,
    BookingSubmissionService,
    BookingStaffService,
    BookingLifecycleService,
    BookingRealtimeService,
    BookingFsmService,
  ],
  exports: [
    BookingService,
    BookingStaffService,
    BookingLifecycleService,
    DocumentsModule,
  ],
})
export class BookingModule {}
