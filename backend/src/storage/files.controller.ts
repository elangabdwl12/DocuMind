import { Controller, Get, NotFoundException, Param, StreamableFile } from '@nestjs/common';
import { Public } from '../common/decorators/public.decorator.js';
import { FileLinks } from './file-links.js';
import { FileStorage } from './file-storage.js';

/** Terbuka tanpa login, tetapi hanya untuk pemegang tautan sementara yang ditandatangani server. */
@Public()
@Controller('files')
export class FilesController {
  constructor(
    private readonly links: FileLinks,
    private readonly storage: FileStorage,
  ) {}

  @Get(':token')
  async download(@Param('token') token: string) {
    const ref = await this.links.verify(token);
    const file = ref && (await this.storage.open(ref.workspaceId, ref.documentId));
    if (!file) throw new NotFoundException('File not found');
    return new StreamableFile(file.stream, { type: 'application/pdf', length: file.size });
  }
}
