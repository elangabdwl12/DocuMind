import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { SearchController } from './search.controller.js';
import { SearchService } from './search.service.js';

@Module({ imports: [AiModule], controllers: [SearchController], providers: [SearchService], exports: [SearchService] })
export class SearchModule {}
