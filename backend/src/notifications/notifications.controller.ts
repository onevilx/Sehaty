import { Controller, Get, Post, Param, Req } from '@nestjs/common';
import { NotificationsService } from './notifications.service';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly service: NotificationsService) {}

  /** GET /notifications — list current user's notifications */
  @Get()
  async findAll(@Req() req: any) {
    // TODO: replace with real user id from JWT guard (Dev 1)
    const userId = req.headers['x-user-id'] || 'mock-user';
    return this.service.findAllForUser(userId);
  }

  /** POST /notifications/:id/read — mark one as read */
  @Post(':id/read')
  async markRead(@Param('id') id: string) {
    return this.service.markAsRead(id);
  }

  /** POST /notifications/read-all — mark all as read */
  @Post('read-all')
  async markAllRead(@Req() req: any) {
    const userId = req.headers['x-user-id'] || 'mock-user';
    return this.service.markAllAsRead(userId);
  }
}
