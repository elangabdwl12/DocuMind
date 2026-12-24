import { DemoLocked } from '../common/guards/demo-mode.guard.js';
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import {
  type AuthUser,
  type CurrentMembership,
  CurrentUser,
  Membership,
} from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { UpdateMemberRoleDto, WorkspaceNameDto } from './dto/workspace.dto.js';
import { WorkspacesService } from './workspaces.service.js';

/**
 * Route dengan :workspaceId otomatis dicek WorkspaceGuard (keanggotaan) dan RolesGuard (@Roles).
 */
@Controller('workspaces')
export class WorkspacesController {
  constructor(private readonly workspaces: WorkspacesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.workspaces.listForUser(user.id);
  }

  @DemoLocked()
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: WorkspaceNameDto) {
    return this.workspaces.create(user.id, dto.name);
  }

  @Get(':workspaceId')
  get(@Membership() membership: CurrentMembership) {
    return this.workspaces.get(membership);
  }

  @Roles('OWNER', 'ADMIN')
  @DemoLocked()
  @Patch(':workspaceId')
  rename(@Membership() membership: CurrentMembership, @Body() dto: WorkspaceNameDto) {
    return this.workspaces.rename(membership, dto.name);
  }

  @Get(':workspaceId/members')
  members(@Membership() membership: CurrentMembership) {
    return this.workspaces.listMembers(membership.workspaceId);
  }

  @Roles('OWNER', 'ADMIN')
  @DemoLocked()
  @Patch(':workspaceId/members/:userId')
  changeRole(
    @Membership() membership: CurrentMembership,
    @Param('userId') userId: string,
    @Body() dto: UpdateMemberRoleDto,
  ) {
    return this.workspaces.changeRole(membership, userId, dto.role);
  }

  @Roles('OWNER', 'ADMIN')
  @DemoLocked()
  @Delete(':workspaceId/members/:userId')
  @HttpCode(204)
  async remove(@Membership() membership: CurrentMembership, @Param('userId') userId: string) {
    await this.workspaces.removeMember(membership, userId);
  }
}
