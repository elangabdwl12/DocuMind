import { Body, Controller, Delete, Get, HttpCode, Put } from '@nestjs/common';
import { type CurrentMembership, Membership } from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { DemoLocked } from '../common/guards/demo-mode.guard.js';
import { RateLimit } from '../common/guards/rate-limit.guard.js';
import { AiConnectionService } from './ai-connection.service.js';
import { ConnectAiDto } from './dto/ai.dto.js';
import { EmbeddingQueue } from './embedding-queue.js';

/** Semua anggota melihat statusnya. Hanya Owner dan Admin yang mengatur kuncinya. */
@Controller('workspaces/:workspaceId/ai')
export class AiController {
  constructor(
    private readonly connections: AiConnectionService,
    private readonly queue: EmbeddingQueue,
  ) {}

  @Get()
  async status(@Membership() { workspaceId }: CurrentMembership) {
    const status = await this.connections.status(workspaceId);
    if (status.connection && status.passages.ready < status.passages.total) await this.queue.resume(workspaceId);
    return status;
  }

  @Roles('OWNER', 'ADMIN')
  @DemoLocked()
  @RateLimit({ limit: 10, ttl: 60_000 })
  @Put()
  async connect(@Membership() membership: CurrentMembership, @Body() { key }: ConnectAiDto) {
    await this.connections.connect(membership, key);
    this.queue.add(membership.workspaceId);
    return this.connections.status(membership.workspaceId);
  }

  @Roles('OWNER', 'ADMIN')
  @DemoLocked()
  @Delete()
  @HttpCode(204)
  async disconnect(@Membership() { workspaceId }: CurrentMembership) {
    await this.connections.disconnect(workspaceId);
  }
}
