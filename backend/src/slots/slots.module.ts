import { Module } from '@nestjs/common';
import { SlotsService } from './slots.service';
import { SlotsController } from './slots.controller';
import { AuthModule } from '../auth/auth.module';
import { SlotsCleanupService } from './slots-cleanup.service';

@Module({
  imports: [AuthModule],
  controllers: [SlotsController],
  providers: [SlotsService, SlotsCleanupService],
  exports: [SlotsService],
})
export class SlotsModule {}
