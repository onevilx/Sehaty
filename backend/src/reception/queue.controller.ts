import {
  Controller,
  Body,
  Param,
  Post,
  UseGuards,
  Get,
  HttpStatus,
  HttpCode,
} from '@nestjs/common';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { QueueService } from './queue.service';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';

@Controller('queues')
@UseGuards(JwtAuthGuard, RolesGuard)
export class QueueController {
  constructor(private readonly queueService: QueueService) {}

  @Get(':resourceId')
  @Roles('admin', 'receptionist', 'doctor')
  getQueueSnapshot(@Param('resourceId') resourceId: string) {
    return this.queueService.getQueueSnapshot(resourceId);
  }
}
