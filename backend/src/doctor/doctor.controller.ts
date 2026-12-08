import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  SaveConsultationDto,
  FinalizeConsultationDto,
  ConsultationHistoryQuery,
} from './consultation.dto';
export { SaveConsultationDto } from './consultation.dto';
import { DoctorService } from './doctor.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';

type AuthRequest = { user: JwtPayload };

@Controller('doctor')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles('doctor')
@RequirePermissions({ action: 'read', resource: 'booking' })
export class DoctorController {
  constructor(private readonly service: DoctorService) {}
  @Get('day')
  day(@Req() req: AuthRequest, @Query('date') date?: string) {
    return this.service.day(req.user.sub, date);
  }
  @Get('week')
  week(@Req() req: AuthRequest, @Query('date') date?: string) {
    return this.service.week(req.user.sub, date);
  }
  @Get('patients')
  patients(@Req() req: AuthRequest, @Query('q') q?: string) {
    return this.service.patients(req.user.sub, q);
  }
  @Get('patients/:id')
  patient(@Req() req: AuthRequest, @Param('id') id: string) {
    return this.service.patient(req.user.sub, id);
  }
  @Get('consultations')
  history(@Req() req: AuthRequest, @Query() query: ConsultationHistoryQuery) {
    return this.service.history(req.user.sub, query);
  }
  @Get('consultations/:bookingId/report')
  report(@Req() req: AuthRequest, @Param('bookingId') id: string) {
    return this.service.report(req.user.sub, id);
  }
  @Post('consultations/:bookingId/finalize')
  @RequirePermissions({ action: 'update', resource: 'booking' })
  finalize(
    @Req() req: AuthRequest,
    @Param('bookingId') id: string,
    @Body() dto: FinalizeConsultationDto,
  ) {
    return this.service.finalize(req.user.sub, id, dto.version);
  }
  @Get('consultations/:bookingId')
  consultation(@Req() req: AuthRequest, @Param('bookingId') id: string) {
    return this.service.consultation(req.user.sub, id);
  }
  @Put('consultations/:bookingId')
  @RequirePermissions({ action: 'update', resource: 'booking' })
  save(
    @Req() req: AuthRequest,
    @Param('bookingId') id: string,
    @Body() dto: SaveConsultationDto,
  ) {
    return this.service.save(req.user.sub, id, dto);
  }
}

@Controller('visits')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles('patient')
@RequirePermissions({ action: 'read', resource: 'booking' })
export class PatientSummaryController {
  constructor(private readonly service: DoctorService) {}
  @Get()
  list(@Req() req: AuthRequest) {
    return this.service.summaries(req.user.sub);
  }
  @Get(':bookingId')
  summary(@Req() req: AuthRequest, @Param('bookingId') id: string) {
    return this.service.summary(req.user.sub, id);
  }
}
