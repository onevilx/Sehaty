import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Patch,
  HttpCode,
  Req,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { BookingReasonDto } from './dto/booking-reason.dto';
import { CreateBookingDto } from './dto/create-booking.dto';
import { BookingService } from './booking.service';
import { BookingHoldsService } from './booking-holds.service';
import { AttachBookingHoldDto } from './dto/attach-booking-hold.dto';
import { BookingSubmissionService } from './booking-submission.service';
import { BookingStaffService } from './booking-staff.service';
import { ListStaffBookingsDto } from './dto/list-staff-bookings.dto';
import { BookingLifecycleService } from './booking-lifecycle.service';
import { BookingActionDto, CancelBookingDto } from './dto/booking-action.dto';
import { bookingActor } from './booking-actor';

type AuthenticatedRequest = Request & {
  user: JwtPayload;
};

@Controller('booking')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles('patient')
@RequirePermissions({ action: 'read', resource: 'booking' })
export class BookingController {
  constructor(
    private readonly bookingService: BookingService,
    private readonly bookingHoldsService: BookingHoldsService,
    private readonly bookingSubmissionService: BookingSubmissionService,
    private readonly bookingStaffService: BookingStaffService,
    private readonly bookingLifecycleService: BookingLifecycleService,
  ) {}

  @Get(':id/staff')
  @Roles('receptionist', 'admin', 'doctor')
  @RequirePermissions({ action: 'read', resource: 'booking' })
  getForStaff(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.bookingStaffService.getForStaff(id, bookingActor(req.user));
  }

  @Post(':id/actions')
  @HttpCode(200)
  @Roles('receptionist', 'admin')
  @RequirePermissions({ action: 'update', resource: 'review' })
  action(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest,
    @Body() dto: BookingActionDto,
  ) {
    return this.bookingLifecycleService.transition(
      id,
      dto.action,
      bookingActor(req.user),
      dto.expectedStatus,
      dto.reason,
    );
  }

  @Post(':id/cancel')
  @RequirePermissions({ action: 'update', resource: 'booking' })
  @HttpCode(200)
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest,
    @Body() dto: CancelBookingDto,
  ) {
    return this.bookingLifecycleService.transition(
      id,
      'cancel',
      bookingActor(req.user),
      dto.expectedStatus,
    );
  }

  @Get()
  @Roles('receptionist', 'admin')
  @RequirePermissions({ action: 'read', resource: 'review' })
  listForStaff(
    @Req() req: AuthenticatedRequest,
    @Query() query: ListStaffBookingsDto,
  ) {
    return this.bookingStaffService.list(req.user.sub, query);
  }

  @Post(':id/submit')
  @RequirePermissions({ action: 'update', resource: 'booking' })
  @HttpCode(200)
  submit(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest,
    @Body() dto: AttachBookingHoldDto,
  ) {
    return this.bookingSubmissionService.submit(id, req.user.sub, dto);
  }

  @Post('from-hold')
  @RequirePermissions({ action: 'create', resource: 'booking' })
  createFromHold(
    @Req() req: AuthenticatedRequest,
    @Body() dto: AttachBookingHoldDto,
  ) {
    return this.bookingHoldsService.attach(req.user.sub, dto);
  }

  @Post(':id/hold')
  @RequirePermissions({ action: 'update', resource: 'booking' })
  attachHold(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest,
    @Body() dto: AttachBookingHoldDto,
  ) {
    return this.bookingHoldsService.attach(req.user.sub, dto, id);
  }

  @Get(':id/hold')
  getHold(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.bookingHoldsService.getForPatient(id, req.user.sub);
  }

  @Post()
  @RequirePermissions({ action: 'create', resource: 'booking' })
  create(@Req() req: AuthenticatedRequest, @Body() dto: CreateBookingDto) {
    return this.bookingService.create(req.user.sub, dto);
  }

  @Patch(':id')
  @RequirePermissions({ action: 'update', resource: 'booking' })
  updateReason(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest,
    @Body() dto: BookingReasonDto,
  ) {
    return this.bookingService.updateReason(id, req.user.sub, dto);
  }

  @Get('mine')
  findMine(@Req() req: AuthenticatedRequest) {
    return this.bookingService.findMine(req.user.sub);
  }

  @Get(':id')
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.bookingService.findOneForPatient(id, req.user.sub);
  }
}
