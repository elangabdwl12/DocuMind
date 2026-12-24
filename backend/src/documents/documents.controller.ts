import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Req, StreamableFile } from '@nestjs/common';
import type { Request } from 'express';
import { type CurrentMembership, Membership } from '../common/decorators/current-user.decorator.js';
import { DemoLocked } from '../common/guards/demo-mode.guard.js';
import { RateLimit } from '../common/guards/rate-limit.guard.js';
import { DocumentsService } from './documents.service.js';
import { CreateDocumentDto, UpdateDocumentDto } from './dto/document.dto.js';
import { UploadsService } from './uploads.service.js';

/** encodeURIComponent melewatkan empat tanda ini, padahal header HTTP mewajibkannya (RFC 8187). */
const percentEncode = (char: string) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`;

/** Keanggotaan sudah dicek WorkspaceGuard; hak ubah per dokumen dicek di service. */
@Controller('workspaces/:workspaceId/documents')
export class DocumentsController {
  constructor(
    private readonly documents: DocumentsService,
    private readonly uploads: UploadsService,
  ) {}

  @Get()
  list(@Membership() membership: CurrentMembership) {
    return this.documents.list(membership);
  }

  @DemoLocked()
  @RateLimit({ limit: 60, ttl: 60_000 })
  @Post()
  create(@Membership() membership: CurrentMembership, @Body() dto: CreateDocumentDto) {
    return this.uploads.create(membership, dto);
  }

  /** Isi request adalah PDF-nya langsung, tanpa pembungkus formulir. */
  @DemoLocked()
  @RateLimit({ limit: 60, ttl: 60_000 })
  @Put(':id/file')
  receive(@Membership() membership: CurrentMembership, @Param('id') id: string, @Req() request: Request) {
    return this.uploads.receive(membership, id, request);
  }

  @Get(':id/file')
  async file(@Membership() membership: CurrentMembership, @Param('id') id: string) {
    const { stream, size, name } = await this.documents.openFile(membership, id);
    return new StreamableFile(stream, {
      type: 'application/pdf',
      length: size,
      disposition: `inline; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, percentEncode)}.pdf`,
    });
  }

  @Get(':id')
  get(@Membership() membership: CurrentMembership, @Param('id') id: string) {
    return this.documents.getWithText(membership, id);
  }

  @DemoLocked()
  @Patch(':id')
  update(@Membership() membership: CurrentMembership, @Param('id') id: string, @Body() dto: UpdateDocumentDto) {
    return this.documents.update(membership, id, dto);
  }

  @DemoLocked()
  @RateLimit({ limit: 20, ttl: 60_000 })
  @Post(':id/read')
  @HttpCode(200)
  retry(@Membership() membership: CurrentMembership, @Param('id') id: string) {
    return this.documents.retry(membership, id);
  }

  @DemoLocked()
  @Delete(':id')
  @HttpCode(204)
  async remove(@Membership() membership: CurrentMembership, @Param('id') id: string) {
    await this.documents.remove(membership, id);
  }
}
