import { Controller, Body, Param, UseGuards, Post } from '@nestjs/common';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { GenerateSlotsDto } from './dto/generate-slots.dto';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { SlotGenerationService } from './slot-generation.service';
@Controller('resources/:resourceId/slots')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles('admin')
export class SlotGenerationController {
  constructor(private readonly slotGenerationService: SlotGenerationService) {}

  @Post('generate')
  // Generation mutates availability; update:slot is the registered slot-write grant.
  @RequirePermissions({ action: 'update', resource: 'slot' })
  generate(
    @Param('resourceId') resourceId: string,
    @Body() dto: GenerateSlotsDto,
  ) {
    return this.slotGenerationService.generate(resourceId, dto);
  }
}
