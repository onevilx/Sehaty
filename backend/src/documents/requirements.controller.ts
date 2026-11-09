import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { GetRequirementsDto } from './dto/get-requirements.dto';
import { RequirementsService } from './requirements.service';

@Controller('booking/requirements')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('patient')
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
