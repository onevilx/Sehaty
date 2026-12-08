import {
  Controller,
  Body,
  Param,
  Post,
  UseGuards,
  Get,
  HttpStatus,
  HttpCode,
  Req,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ReceptionService } from './reception.service';
import { ReviewActionDto } from './dto/review-action.dto';
import { QueueService } from './queue.service';
import { Request } from 'express';
import { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { bookingActor } from '../booking/booking-actor';

type AuthenticatedRequest = Request & { user: JwtPayload };

@Controller('reviews')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
export class ReceptionController {
  constructor(
    private readonly receptionService: ReceptionService,
    private readonly queueService: QueueService,
  ) {}
  @HttpCode(HttpStatus.OK)
  @Post(':id/action')
  @Roles('receptionist', 'admin')
  @RequirePermissions({ action: 'update', resource: 'review' })
  reviewAction(
    @Param('id') bookingId: string,
    @Body() dto: ReviewActionDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.receptionService.reviewAction(
      bookingId,
      dto,
      bookingActor(req.user),
    );
  }

  @Get('next')
  @Roles('receptionist', 'admin')
  @RequirePermissions({ action: 'read', resource: 'review' })
  getNextBookingForReview(@Req() req: AuthenticatedRequest) {
    return this.receptionService.getNextBookingForReview(
      bookingActor(req.user),
    );
  }

  @Get(':id')
  @Roles('receptionist', 'admin')
  @RequirePermissions({ action: 'read', resource: 'review' })
  getBookingById(
    @Param('id') bookingId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.receptionService.getBookingById(
      bookingId,
      bookingActor(req.user),
    );
  }

  @Post(':id/queue')
  @Roles('receptionist', 'admin')
  @RequirePermissions({ action: 'create', resource: 'queue' })
  enqueueBooking(
    @Param('id') bookingId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.queueService.enqueueBooking(bookingId, {
      userId: req.user.sub,
      roles: req.user.roles,
    });
  }
}
