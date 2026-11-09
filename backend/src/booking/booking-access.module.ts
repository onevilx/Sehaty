import { Module } from '@nestjs/common';
import { BookingAccessService } from './booking-access.service';

// A narrow shared dependency avoids DocumentsModule <-> BookingModule cycles.
@Module({ providers: [BookingAccessService], exports: [BookingAccessService] })
export class BookingAccessModule {}
