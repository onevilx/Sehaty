import {
  Body,
  Controller,
  Get,
  Param,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsString, MaxLength } from 'class-validator';
import { DoctorService } from './doctor.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';

export class SaveConsultationDto {
  @IsString() @MaxLength(10000) note!: string;
  @IsString() @MaxLength(10000) instructions!: string;
}
type AuthRequest = { user: JwtPayload };

@Controller('doctor')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('doctor')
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
  @Get('consultations/:bookingId')
  consultation(@Req() req: AuthRequest, @Param('bookingId') id: string) {
    return this.service.consultation(req.user.sub, id);
  }
  @Put('consultations/:bookingId')
  save(
    @Req() req: AuthRequest,
    @Param('bookingId') id: string,
    @Body() dto: SaveConsultationDto,
  ) {
    return this.service.save(req.user.sub, id, dto);
  }
}

@Controller('visits')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('patient')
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
