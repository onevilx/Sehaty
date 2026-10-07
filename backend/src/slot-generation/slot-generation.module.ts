import { Module } from '@nestjs/common';
import { SlotGenerationController } from './slot-generation.controller';
import { SlotGenerationService } from './slot-generation.service';

@Module({
  controllers: [SlotGenerationController],
  providers: [SlotGenerationService]
})
export class SlotGenerationModule {}
