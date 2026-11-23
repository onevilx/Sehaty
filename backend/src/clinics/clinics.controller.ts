import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { ClinicsService } from './clinics.service';
import { UpdateClinicDto } from './dto/update-clinic.dto';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

@Controller('clinic')
export class ClinicsController {
  constructor(private readonly clinicsService: ClinicsService) {}

  @Get()
  findCurrent() {
    return this.clinicsService.findCurrent();
  }

  @Patch()
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles('admin')
  // Clinic configuration shares the registered clinic-resource administration grant.
  @RequirePermissions({ action: 'update', resource: 'resource' })
  updateCurrent(@Body() dto: UpdateClinicDto) {
    return this.clinicsService.updateCurrent(dto);
  }
}
