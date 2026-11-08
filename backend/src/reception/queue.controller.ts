import {
  Controller,
  Param,
  Post,
  UseGuards,
  Get,
  HttpStatus,
  HttpCode,
  Req,
} from '@nestjs/common';
import { Request } from 'express';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { QueueActor, QueueService } from './queue.service';

type AuthenticatedRequest = Request & {
  user: JwtPayload;
};

@Controller('queue')
@UseGuards(JwtAuthGuard, RolesGuard)
export class QueueController {
  constructor(private readonly queueService: QueueService) {}

  private getActor(request: AuthenticatedRequest): QueueActor {
    return {
      userId: request.user.sub,
      roles: request.user.roles,
    };
  }

  @Get(':resourceId')
  @Roles('admin', 'receptionist', 'doctor')
  getQueueSnapshot(
    @Req() request: AuthenticatedRequest,
    @Param('resourceId') resourceId: string,
  ) {
    return this.queueService.getQueueSnapshot(
      this.getActor(request),
      resourceId,
    );
  }

  @HttpCode(HttpStatus.OK)
  @Post(':entryId/call')
  @Roles('doctor', 'admin')
  callQueueEntry(
    @Req() request: AuthenticatedRequest,
    @Param('entryId') entryId: string,
  ) {
    return this.queueService.callQueueEntry(this.getActor(request), entryId);
  }

  @HttpCode(HttpStatus.OK)
  @Post(':entryId/start')
  @Roles('doctor', 'admin')
  startQueueEntry(
    @Req() request: AuthenticatedRequest,
    @Param('entryId') entryId: string,
  ) {
    return this.queueService.startQueueEntry(this.getActor(request), entryId);
  }

  @HttpCode(HttpStatus.OK)
  @Post(':entryId/complete')
  @Roles('doctor', 'admin')
  completeQueueEntry(
    @Req() request: AuthenticatedRequest,
    @Param('entryId') entryId: string,
  ) {
    return this.queueService.completeQueueEntry(
      this.getActor(request),
      entryId,
    );
  }
}
