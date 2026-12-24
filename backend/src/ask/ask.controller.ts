import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { type CurrentMembership, Membership } from '../common/decorators/current-user.decorator.js';
import { RateLimit } from '../common/guards/rate-limit.guard.js';
import { type DemoVisitor, Visitor } from '../demo/visitor.js';
import { AskDto, InsightsDto, QuestionScopeDto, SummaryDto } from './dto/ask.dto.js';
import { InsightsService } from './insights.service.js';
import { QuestionsService } from './questions.service.js';
import { SummaryService } from './summary.service.js';

@Controller('workspaces/:workspaceId')
export class AskController {
  constructor(
    private readonly insights: InsightsService,
    private readonly questions: QuestionsService,
    private readonly summaries: SummaryService,
  ) {}

  @Get('insights')
  forDashboard(@Membership() { workspaceId }: CurrentMembership, @Query() { timeZone }: InsightsDto) {
    return this.insights.forWorkspace(workspaceId, timeZone);
  }

  @Get('questions')
  list(
    @Membership() membership: CurrentMembership,
    @Visitor() visitor: DemoVisitor | null,
    @Query() { documentId }: QuestionScopeDto,
  ) {
    return this.questions.list(membership, visitor, documentId);
  }

  @Delete('questions')
  @HttpCode(204)
  async clear(
    @Membership() membership: CurrentMembership,
    @Visitor() visitor: DemoVisitor | null,
    @Query() { documentId }: QuestionScopeDto,
  ) {
    await this.questions.clear(membership, visitor, documentId);
  }

  /** Jawabannya satu objek JSON per baris, dikirim selagi Gemini menulis. */
  @RateLimit({ limit: 15, ttl: 60_000 })
  @Post('questions')
  async ask(
    @Membership() membership: CurrentMembership,
    @Visitor() visitor: DemoVisitor | null,
    @Body() dto: AskDto,
    @Res() res: Response,
  ) {
    const context = await this.questions.start(membership, visitor, dto);
    // Halaman ditutup: berhenti menulis agar jatah Gemini tidak terbuang.
    const stop = new AbortController();
    res.on('close', () => stop.abort());
    res.status(200).setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('X-Accel-Buffering', 'no'); // proxy tidak boleh menahan potongannya
    for await (const event of this.questions.answer(membership, visitor, dto, context, stop.signal)) {
      res.write(`${JSON.stringify(event)}\n`);
    }
    res.end();
  }

  @RateLimit({ limit: 10, ttl: 60_000 })
  @Post('documents/:id/summary')
  @HttpCode(200)
  summarize(
    @Membership() { workspaceId }: CurrentMembership,
    @Visitor() visitor: DemoVisitor | null,
    @Param('id') id: string,
    @Body() { lang }: SummaryDto,
  ) {
    return this.summaries.create(workspaceId, visitor, id, lang);
  }
}
