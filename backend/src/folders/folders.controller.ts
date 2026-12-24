import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { type CurrentMembership, Membership } from '../common/decorators/current-user.decorator.js';
import { DemoLocked } from '../common/guards/demo-mode.guard.js';
import { FolderNameDto } from './dto/folder.dto.js';
import { FoldersService } from './folders.service.js';

/** Keanggotaan sudah dicek WorkspaceGuard; hak ubah per folder dicek di service. */
@Controller('workspaces/:workspaceId/folders')
export class FoldersController {
  constructor(private readonly folders: FoldersService) {}

  @Get()
  list(@Membership() membership: CurrentMembership) {
    return this.folders.list(membership);
  }

  @DemoLocked()
  @Post()
  create(@Membership() membership: CurrentMembership, @Body() dto: FolderNameDto) {
    return this.folders.create(membership, dto.name);
  }

  @DemoLocked()
  @Patch(':id')
  rename(@Membership() membership: CurrentMembership, @Param('id') id: string, @Body() dto: FolderNameDto) {
    return this.folders.rename(membership, id, dto.name);
  }

  @DemoLocked()
  @Delete(':id')
  @HttpCode(204)
  async remove(@Membership() membership: CurrentMembership, @Param('id') id: string) {
    await this.folders.remove(membership, id);
  }
}
