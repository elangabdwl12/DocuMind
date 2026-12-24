import { Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import {
  type AuthUser,
  type CurrentMembership,
  CurrentUser,
  Membership,
} from '../common/decorators/current-user.decorator.js';
import { DemoLocked } from '../common/guards/demo-mode.guard.js';
import { Public } from '../common/decorators/public.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { RateLimit } from '../common/guards/rate-limit.guard.js';
import { InviteTokenPipe } from './invite-token.pipe.js';
import { InvitesService } from './invites.service.js';

/** Kelola tautan undangan (Owner/Admin). */
@Roles('OWNER', 'ADMIN')
@Controller('workspaces/:workspaceId/invites')
export class WorkspaceInvitesController {
  constructor(private readonly invites: InvitesService) {}

  @Get()
  list(@Membership() membership: CurrentMembership) {
    return this.invites.listActive(membership.workspaceId);
  }

  @DemoLocked()
  @Post()
  create(@Membership() membership: CurrentMembership) {
    return this.invites.create(membership);
  }

  @DemoLocked()
  @Delete(':inviteId')
  @HttpCode(204)
  async revoke(@Membership() membership: CurrentMembership, @Param('inviteId') inviteId: string) {
    await this.invites.revoke(membership.workspaceId, inviteId);
  }
}

/** Dipakai penerima tautan. Rate limit ketat agar token tidak bisa ditebak dengan mencoba-coba. */
@Controller('invites/:token')
export class InviteAcceptController {
  constructor(private readonly invites: InvitesService) {}

  @Public()
  @RateLimit({ limit: 20, ttl: 60_000 })
  @Get()
  preview(@Param('token', InviteTokenPipe) token: string, @CurrentUser() user?: AuthUser) {
    return this.invites.preview(token, user?.id);
  }

  @DemoLocked()
  @RateLimit({ limit: 10, ttl: 60_000 })
  @Post('accept')
  @HttpCode(200)
  accept(@Param('token', InviteTokenPipe) token: string, @CurrentUser() user: AuthUser) {
    return this.invites.accept(token, user.id);
  }
}
