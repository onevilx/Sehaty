import { Controller, Get, Param, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { Roles } from '../auth/decorators/roles.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { QueueService } from './queue.service';

type AuthenticatedRequest = Request & {
  user: JwtPayload;
};

@Controller('bookings')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
export class PatientQueueController {
  constructor(private readonly queueService: QueueService) {}

  @Get(':bookingId/queue-status')
  @Roles('patient')
  @RequirePermissions({ action: 'read', resource: 'queue' })
  getPatientQueueStatus(
    @Req() request: AuthenticatedRequest,
    @Param('bookingId') bookingId: string,
  ) {
    const patientId = request.user.sub; //user id is registred in the sub property of the JWT payload

    return this.queueService.getPatientQueueStatus(patientId, bookingId);
  }
}
