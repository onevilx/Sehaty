import {
  Controller,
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

@Controller('queue')
@UseGuards(JwtAuthGuard, RolesGuard)
export class QueueController {
  constructor(private readonly queueService: QueueService) {}

  @Get(':resourceId')
  @Roles('admin', 'receptionist', 'doctor')
  getQueueSnapshot(@Param('resourceId') resourceId: string) {
    return this.queueService.getQueueSnapshot(resourceId);
  }

  @HttpCode(HttpStatus.OK)
  @Post(':entryId/call')
  @Roles('doctor', 'admin')
  callQueueEntry(@Param('entryId') entryId: string) {
    return this.queueService.callQueueEntry(entryId);
  }

  @HttpCode(HttpStatus.OK)
  @Post(':entryId/start')
  @Roles('doctor', 'admin')
  startQueueEntry(@Param('entryId') entryId: string) {
    return this.queueService.startQueueEntry(entryId);
  }

  @HttpCode(HttpStatus.OK)
  @Post(':entryId/complete')
  @Roles('doctor', 'admin')
  completeQueueEntry(@Param('entryId') entryId:string){
    return this.queueService.completeQueueEntry(entryId);    
  }

}
