import { Controller, Body, Param, UseGuards, Post } from '@nestjs/common';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { GenerateSlotsDto } from './dto/generate-slots.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { SlotGenerationService } from './slot-generation.service';
@Controller('resources/:resourceId/slots')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class SlotGenerationController {
  constructor(private readonly slotGenerationService: SlotGenerationService) {}

  @Post('generate')
  generate(
    @Param('resourceId') resourceId: string,
    @Body() dto: GenerateSlotsDto,
  ) {
    return this.slotGenerationService.generate(resourceId, dto);
  }
}
