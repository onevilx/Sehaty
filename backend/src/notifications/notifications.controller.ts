import { Controller, Get, Post, Param, Req, UseGuards } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { Request } from 'express';
import { JwtPayload } from 'src/auth/interfaces/jwt-payload.interface';

@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private readonly service: NotificationsService) {}

  @Get('unread-count')
  unreadCount(@Req() req: Request & { user: JwtPayload }) {
    return this.service.unreadCount(req.user.sub);
  }

  /** GET /notifications — list current user's notifications */
  @Get()
  async findAll(@Req() req: Request & { user: JwtPayload }) {
    return this.service.findAllForUser(req.user.sub);
  }

  /** POST /notifications/:id/read — mark one as read */
  @Post(':id/read')
  async markRead(
    @Param('id') id: string,
    @Req() req: Request & { user: JwtPayload },
  ) {
    return this.service.markAsRead(id, req.user.sub);
  }

  /** POST /notifications/read-all — mark all as read */
  @Post('read-all')
  async markAllRead(@Req() req: Request & { user: JwtPayload }) {
    return this.service.markAllAsRead(req.user.sub);
  }
}
