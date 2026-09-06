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
// import { ReceptionModule } from './modules/reception/reception.module';
// import { ReceptionController } from './src/modules/reception.controller';
// import { ReceptionController } from './modules/reception/reception.controller';
// import { ReceptionService } from './modules/reception/reception.service';
import { ReceptionController } from './modules/reception/reception.controller';
import { ReceptionService } from './modules/reception/reception.service';
import { ReceptionModule } from './modules/reception/reception.module';
// import { ReceptionController } 
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    EventEmitterModule.forRoot(),
    PrismaModule,
    GatewayModule,
    NotificationsModule,
    AnalyticsModule,
    AuthModule,
    UsersModule,
    ReceptionModule,
    // ReceptionModule,
  ],
  controllers: [AppController, ReceptionController],
  providers: [AppService, ReceptionService],
})
export class AppModule {}
