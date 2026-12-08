import { Module } from '@nestjs/common';
import { SlotGenerationController } from './slot-generation.controller';
import { SlotGenerationService } from './slot-generation.service';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [AuthModule],
  controllers: [SlotGenerationController],
  providers: [SlotGenerationService],
})
export class SlotGenerationModule {}
