import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { GetRequirementsDto } from './dto/get-requirements.dto';
import { RequirementsService } from './requirements.service';

@Controller('booking/requirements')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles('patient')
@RequirePermissions({ action: 'read', resource: 'booking' })
export class RequirementsController {
  constructor(private readonly requirements: RequirementsService) {}

  @Get()
  get(@Query() dto: GetRequirementsDto) {
    return {
      type: dto.type,
      required: this.requirements.getRequired(dto.type),
    };
  }
}
