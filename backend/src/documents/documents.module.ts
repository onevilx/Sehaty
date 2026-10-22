import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';
import { RequirementsService } from './requirements.service';
import { MinioStorageAdapter } from './storage/minio-storage.adapter';
import { STORAGE_ADAPTER } from './documents.constants';
import { RequirementsController } from './requirements.controller';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [RequirementsController, DocumentsController],
  providers: [
    DocumentsService,
    RequirementsService,
    {
      provide: STORAGE_ADAPTER,
      useClass: MinioStorageAdapter,
    },
  ],
  exports: [RequirementsService], // BookingService needs this in M4
})
export class DocumentsModule {}
