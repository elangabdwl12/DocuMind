import { Controller, Get, Query } from '@nestjs/common';
import { type CurrentMembership, Membership } from '../common/decorators/current-user.decorator.js';
import { type DemoVisitor, Visitor } from '../demo/visitor.js';
import { RateLimit } from '../common/guards/rate-limit.guard.js';
import { SearchDto } from './dto/search.dto.js';
import { SearchService } from './search.service.js';

@Controller('workspaces/:workspaceId/search')
export class SearchController {
  constructor(private readonly service: SearchService) {}

  /** Tiap pencarian makna memakai jatah Gemini, jadi batasnya lebih ketat daripada halaman biasa. */
  @RateLimit({ limit: 40, ttl: 60_000 })
  @Get()
  search(
    @Membership() { workspaceId }: CurrentMembership,
    @Visitor() visitor: DemoVisitor | null,
    @Query() dto: SearchDto,
  ) {
    return this.service.search(workspaceId, visitor?.aiAllowed === false ? { ...dto, mode: 'words' } : dto);
  }
}
