import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { GatewayModule } from './gateway/gateway.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { BookingModule } from './booking/booking.module';
import { DocumentsModule } from './documents/documents.module';

import { ResourcesModule } from './resources/resources.module';
import { SlotsModule } from './slots/slots.module';
import { ScheduleModule } from '@nestjs/schedule';
import { SchedulesModule } from './schedules/schedules.module';
import { SlotGenerationModule } from './slot-generation/slot-generation.module';
import { ClinicsModule } from './clinics/clinics.module';
// q
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '../.env',
    }),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    PrismaModule,
    GatewayModule,
    NotificationsModule,
    AnalyticsModule,
    AuthModule,
    UsersModule,
    // Register /booking/requirements before BookingController's /booking/:id.
    DocumentsModule,
    BookingModule,
    ResourcesModule,
    SlotsModule,
    SchedulesModule,
    SlotGenerationModule,
    ClinicsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
