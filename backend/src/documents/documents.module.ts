import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { DocumentsController } from './documents.controller.js';
import { DocumentsService } from './documents.service.js';
import { ReaderClient } from './reader-client.js';
import { ReadingQueue } from './reading-queue.js';
import { UploadsService } from './uploads.service.js';

@Module({
  imports: [StorageModule, AiModule],
  controllers: [DocumentsController],
  providers: [DocumentsService, UploadsService, ReadingQueue, ReaderClient],
})
export class DocumentsModule {}
