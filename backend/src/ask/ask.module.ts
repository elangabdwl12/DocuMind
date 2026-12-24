import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { SearchModule } from '../search/search.module.js';
import { AskController } from './ask.controller.js';
import { InsightsService } from './insights.service.js';
import { QuestionsService } from './questions.service.js';
import { SummaryService } from './summary.service.js';

@Module({
  imports: [AiModule, SearchModule],
  controllers: [AskController],
  providers: [InsightsService, QuestionsService, SummaryService],
})
export class AskModule {}
