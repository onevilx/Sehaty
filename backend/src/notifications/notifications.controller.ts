import { Controller, Get, Post, Param, Req, UseGuards } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { Request } from 'express';
import { JwtPayload } from '../auth/interfaces/jwt-payload.interface';

@Controller('notifications')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions({ action: 'read', resource: 'notification' })
export class NotificationsController {
  constructor(private readonly service: NotificationsService) {}

  @Get('unread-count')
  unreadCount(@Req() req: Request & { user: JwtPayload }) {
    return this.service.unreadCount(req.user.sub);
  }

  @Get()
  async findAll(@Req() req: Request & { user: JwtPayload }) {
    return this.service.findAllForUser(req.user.sub);
  }

  @Post(':id/read')
  @RequirePermissions({ action: 'update', resource: 'notification' })
  async markRead(
    @Param('id') id: string,
    @Req() req: Request & { user: JwtPayload },
  ) {
    return this.service.markAsRead(id, req.user.sub);
  }

  @Post('read-all')
  @RequirePermissions({ action: 'update', resource: 'notification' })
  async markAllRead(@Req() req: Request & { user: JwtPayload }) {
    return this.service.markAllAsRead(req.user.sub);
  }
}
