import { GatewayModule } from '../gateway/gateway.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { DocumentNotificationsListener } from './document-notifications.listener';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';
import { RequirementsService } from './requirements.service';
import { MinioStorageAdapter } from './storage/minio-storage.adapter';
import { STORAGE_ADAPTER } from './documents.constants';
import { RequirementsController } from './requirements.controller';
import { BookingAccessModule } from '../booking/booking-access.module';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    BookingAccessModule,
    NotificationsModule,
    GatewayModule,
  ],
  controllers: [RequirementsController, DocumentsController],
  providers: [
    DocumentsService,
    DocumentNotificationsListener,
    RequirementsService,
    {
      provide: STORAGE_ADAPTER,
      useClass: MinioStorageAdapter,
    },
  ],
  exports: [RequirementsService, DocumentsService],
})
export class DocumentsModule {}
