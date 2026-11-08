import {
  Controller,
  Get,
  Param,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { QueueService } from './queue.service';

type AuthenticatedRequest = Request & {
  user: JwtPayload;
};

@Controller('bookings')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PatientQueueController {
  constructor(private readonly queueService: QueueService) {}

  @Get(':bookingId/queue-status')
  @Roles('patient')
  getPatientQueueStatus(
    @Req() request: AuthenticatedRequest,
    @Param('bookingId') bookingId: string,
  ) {
    const patientId = request.user.sub;//user id is registred in the sub property of the JWT payload

    return this.queueService.getPatientQueueStatus(
      patientId,
      bookingId,
    );
  }
}