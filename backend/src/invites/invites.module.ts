import { Module } from '@nestjs/common';
import { InviteAcceptController, WorkspaceInvitesController } from './invites.controller.js';
import { InvitesService } from './invites.service.js';

@Module({
  controllers: [WorkspaceInvitesController, InviteAcceptController],
  providers: [InvitesService],
})
export class InvitesModule {}
