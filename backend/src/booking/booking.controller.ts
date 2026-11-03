import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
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
import { CreateBookingDto } from './dto/create-booking.dto';
import { BookingService } from './booking.service';
import { BookingHoldsService } from './booking-holds.service';
import { AttachBookingHoldDto } from './dto/attach-booking-hold.dto';
import { BookingSubmissionService } from './booking-submission.service';
import { BookingStaffService } from './booking-staff.service';
import { ListStaffBookingsDto } from './dto/list-staff-bookings.dto';

// Intersection Types between in Request (req of express) & user => Request properties + required user: JwtPayload
type AuthenticatedRequest = Request & {
  user: JwtPayload;
};

@Controller('booking')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('patient')
export class BookingController {
  constructor(
    private readonly bookingService: BookingService,
    private readonly bookingHoldsService: BookingHoldsService,
    private readonly bookingSubmissionService: BookingSubmissionService,
    private readonly bookingStaffService: BookingStaffService,
  ) {}

  @Get()
  @Roles('receptionist', 'admin')
  listForStaff(
    @Req() req: AuthenticatedRequest,
    @Query() query: ListStaffBookingsDto,
  ) {
    return this.bookingStaffService.list(req.user.sub, query);
  }

  @Post(':id/submit')
  @HttpCode(200)
  submit(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest,
    @Body() dto: AttachBookingHoldDto,
  ) {
    return this.bookingSubmissionService.submit(id, req.user.sub, dto);
  }

  @Post('from-hold')
  createFromHold(
    @Req() req: AuthenticatedRequest,
    @Body() dto: AttachBookingHoldDto,
  ) {
    return this.bookingHoldsService.attach(req.user.sub, dto);
  }

  @Post(':id/hold')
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
  create(@Req() req: AuthenticatedRequest, @Body() dto: CreateBookingDto) {
    return this.bookingService.create(req.user.sub, dto);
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
