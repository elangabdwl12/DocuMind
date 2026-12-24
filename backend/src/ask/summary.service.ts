import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AiBudget } from '../ai/ai-budget.js';
import { AiConnectionService } from '../ai/ai-connection.service.js';
import { Gemini } from '../ai/gemini.js';
import type { DemoVisitor } from '../demo/visitor.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { asHttpError, NOT_CONNECTED } from './ai-http.js';
import { type Lang, SUMMARY_SCHEMA, summaryRequest } from './prompts.js';

/** Tersimpan di Document.summary. */
export interface DocumentSummary {
  lang: Lang;
  text: string;
  facts: { label: string; value: string; chunkId: string; page: number }[];
  questions: string[];
}

@Injectable()
export class SummaryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly connections: AiConnectionService,
    private readonly gemini: Gemini,
    private readonly budget: AiBudget,
  ) {}

  async create(workspaceId: string, visitor: DemoVisitor | null, documentId: string, lang: Lang) {
    const doc = await this.prisma.document.findFirst({
      where: { id: documentId, workspaceId },
      select: {
        name: true,
        chunks: { orderBy: { position: 'asc' }, select: { id: true, page: true, text: true } },
      },
    });
    if (!doc) throw new NotFoundException('Document not found');
    if (!doc.chunks.length) throw new ConflictException('There is no document text to answer from yet');
    try {
      const key = await this.connections.openKey(workspaceId);
      if (!key) throw new ConflictException(NOT_CONNECTED);
      await this.budget.spend(workspaceId, visitor);
      const passages = doc.chunks.map((c) => ({ ...c, document: { id: documentId, name: doc.name } }));
      const reply = await this.gemini.writeJson(key, summaryRequest(passages, lang), SUMMARY_SCHEMA);
      const summary = toSummary(reply, lang, doc.chunks);
      await this.prisma.document.updateMany({
        where: { id: documentId, workspaceId },
        data: { summary: { ...summary } },
      });
      return summary;
    } catch (error) {
      throw asHttpError(error);
    }
  }
}

/** Skema menjamin bentuknya, bukan kebenarannya: fakta yang sumbernya tidak ada dibuang. */
export function toSummary(reply: unknown, lang: Lang, chunks: { id: string; page: number }[]): DocumentSummary {
  const { summary, facts, questions } = reply as {
    summary: string;
    facts: { label: string; value: string; passage: number }[];
    questions: string[];
  };
  return {
    lang,
    text: summary.trim(),
    facts: facts
      .flatMap(({ label, value, passage }) => {
        const chunk = chunks[passage - 1];
        return chunk ? [{ label, value, chunkId: chunk.id, page: chunk.page }] : [];
      })
      .slice(0, 5),
    questions: questions.slice(0, 3),
  };
}
