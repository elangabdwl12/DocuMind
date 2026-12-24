import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import { type CurrentMembership, Membership } from '../common/decorators/current-user.decorator.js';
import { NotificationsService } from './notifications.service.js';

/** Setiap orang hanya melihat dan menandai pemberitahuannya sendiri. */
@Controller('workspaces/:workspaceId/notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(@Membership() membership: CurrentMembership) {
    return this.notifications.list(membership);
  }

  @Post('read')
  @HttpCode(204)
  async markAllRead(@Membership() membership: CurrentMembership) {
    await this.notifications.markAllRead(membership);
  }
}
