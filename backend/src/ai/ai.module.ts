import { Module } from '@nestjs/common';
import { SecretBox } from '../common/crypto/secret-box.js';
import { AiBudget } from './ai-budget.js';
import { AiConnectionService } from './ai-connection.service.js';
import { AiController } from './ai.controller.js';
import { EmbeddingQueue } from './embedding-queue.js';
import { Gemini } from './gemini.js';

@Module({
  controllers: [AiController],
  providers: [AiBudget, AiConnectionService, EmbeddingQueue, Gemini, SecretBox],
  exports: [AiBudget, AiConnectionService, EmbeddingQueue, Gemini],
})
export class AiModule {}
