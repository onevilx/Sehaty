import { BookingModule } from './booking/booking.module';
import { DocumentsModule } from './documents/documents.module';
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
import { ReceptionModule } from './reception/reception.module';
import { ScheduleModule } from '@nestjs/schedule';
import { ClinicsModule } from './clinics/clinics.module';
import { ResourcesModule } from './resources/resources.module';
import { SchedulesModule } from './schedules/schedules.module';
import { SlotsModule } from './slots/slots.module';
import { SlotGenerationModule } from './slot-generation/slot-generation.module';
import { DoctorModule } from './doctor/doctor.module';
import { RbacModule } from './rbac/rbac.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../.env'],
    }),
    EventEmitterModule.forRoot(),
    ScheduleModule.forRoot(),
    PrismaModule,
    GatewayModule,
    NotificationsModule,
    AnalyticsModule,
    AuthModule,
    UsersModule,
    DocumentsModule,
    BookingModule,
    ReceptionModule,
    ClinicsModule,
    ResourcesModule,
    SchedulesModule,
    SlotsModule,
    SlotGenerationModule,
    DoctorModule,
    RbacModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
