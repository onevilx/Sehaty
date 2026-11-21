import { Module } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { NotificationsController } from './notifications.controller';
import { AuthModule } from '../auth/auth.module';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { MutationNotificationsInterceptor } from './mutation-notifications.interceptor';

@Module({
  imports: [AuthModule],
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    { provide: APP_INTERCEPTOR, useClass: MutationNotificationsInterceptor },
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
