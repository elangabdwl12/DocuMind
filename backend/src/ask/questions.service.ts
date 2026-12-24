import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { AiBudget } from '../ai/ai-budget.js';
import { AiConnectionService } from '../ai/ai-connection.service.js';
import { AiError, Gemini } from '../ai/gemini.js';
import type { CurrentMembership } from '../common/decorators/current-user.decorator.js';
import type { DemoVisitor } from '../demo/visitor.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { type Passage, SearchService } from '../search/search.service.js';
import { asHttpError, NOT_CONNECTED } from './ai-http.js';
import { CitationWriter } from './citations.js';
import type { AskDto } from './dto/ask.dto.js';
import { answerRequest } from './prompts.js';

const HISTORY = 20;
/** Percakapan sebelumnya yang ikut dikirim, agar "bagaimana dengan dendanya?" bisa dipahami. */
const CONTEXT = 2;

const questionSelect = {
  id: true,
  text: true,
  answer: true,
  createdAt: true,
  citations: {
    orderBy: { number: 'asc' },
    select: {
      number: true,
      chunk: { select: { id: true, page: true, text: true, document: { select: { id: true, name: true } } } },
    },
  },
} as const satisfies Prisma.QuestionSelect;
type QuestionRow = Prisma.QuestionGetPayload<{ select: typeof questionSelect }>;

const toSource = (number: number, { id, ...passage }: Passage) => ({ number, chunkId: id, ...passage });
const toView = ({ citations, ...question }: QuestionRow) => ({
  ...question,
  sources: citations.map(({ number, chunk }) => toSource(number, chunk)),
});

export type AskEvent =
  | { type: 'text'; text: string }
  | { type: 'source'; source: ReturnType<typeof toSource> }
  | { type: 'done'; question: ReturnType<typeof toView> }
  | { type: 'error'; message: string };

/**
 * Tanya jawab. Setiap orang hanya melihat pertanyaannya sendiri.
 * visitor hanya ada di demo online: di sana satu akun dipakai banyak orang, jadi sesinya ikut diperiksa.
 */
@Injectable()
export class QuestionsService {
  private readonly logger = new Logger(QuestionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly connections: AiConnectionService,
    private readonly search: SearchService,
    private readonly gemini: Gemini,
    private readonly budget: AiBudget,
  ) {}

  /** Yang terbaru di akhir, seperti percakapan. Pengunjung demo juga melihat pertanyaan contoh. */
  async list(
    { workspaceId, userId }: CurrentMembership,
    visitor: DemoVisitor | null,
    documentId?: string,
    take = HISTORY,
  ) {
    const rows = await this.prisma.question.findMany({
      where: {
        workspaceId,
        userId,
        documentId: documentId ?? null,
        ...(visitor && { OR: [{ sessionId: null }, { sessionId: visitor.sessionId }] }),
      },
      orderBy: { createdAt: 'desc' },
      take,
      select: questionSelect,
    });
    return rows.reverse().map(toView);
  }

  async clear({ workspaceId, userId }: CurrentMembership, visitor: DemoVisitor | null, documentId?: string) {
    await this.prisma.question.deleteMany({
      where: {
        workspaceId,
        userId,
        documentId: documentId ?? null,
        ...(visitor && { sessionId: visitor.sessionId }),
      },
    });
  }

  /** Semua yang bisa ditolak diperiksa di sini, sebelum jawaban mulai dikirim. */
  async start(actor: CurrentMembership, visitor: DemoVisitor | null, { text, documentId }: AskDto) {
    const { workspaceId } = actor;
    if (documentId) {
      const found = await this.prisma.document.count({ where: { id: documentId, workspaceId } });
      if (!found) throw new NotFoundException('Document not found');
    }
    const sample = visitor && (await this.sample(workspaceId, text, documentId));
    if (sample) return { sample };
    try {
      const key = await this.connections.openKey(workspaceId);
      if (!key) throw new ConflictException(NOT_CONNECTED);
      await this.budget.spend(workspaceId, visitor);
      const earlier = await this.list(actor, visitor, documentId, CONTEXT);
      const always = earlier.at(-1)?.sources.map((s) => s.chunkId) ?? [];
      const passages = await this.search.passagesFor(workspaceId, key, text, documentId ?? null, always);
      if (!passages.length) throw new ConflictException('There is no document text to answer from yet');
      return { key, passages, earlier };
    } catch (error) {
      throw asHttpError(error);
    }
  }

  /** Pertanyaan contoh di demo online dijawab dari yang tersimpan, jadi tetap berjalan saat jatah AI habis. */
  private sample(workspaceId: string, text: string, documentId?: string) {
    return this.prisma.question.findFirst({
      where: {
        workspaceId,
        sessionId: null,
        documentId: documentId ?? null,
        text: { equals: text, mode: 'insensitive' },
      },
      select: questionSelect,
    });
  }

  /** Jawaban yang dihentikan di tengah jalan tidak disimpan. */
  async *answer(
    { workspaceId, userId }: CurrentMembership,
    visitor: DemoVisitor | null,
    { text, documentId }: AskDto,
    context: Awaited<ReturnType<QuestionsService['start']>>,
    stop: AbortSignal,
  ): AsyncGenerator<AskEvent> {
    const question = { workspaceId, userId, documentId, text, sessionId: visitor?.sessionId };
    if (context.sample) {
      const { answer, citations } = context.sample;
      const copies = citations.map(({ number, chunk }) => ({ number, chunkId: chunk.id }));
      yield { type: 'done', question: await this.save({ ...question, answer }, copies) };
      return;
    }
    const { key, passages, earlier } = context;
    const writer = new CitationWriter(passages);
    let announced = 0;
    try {
      for await (const part of this.gemini.write(key, answerRequest(text, passages, earlier), stop)) {
        const ready = writer.push(part);
        // Sumber dikirim sebelum teksnya, jadi nomor yang muncul langsung bisa diklik.
        for (; announced < writer.cited.length; announced += 1) {
          yield { type: 'source', source: toSource(announced + 1, writer.cited[announced]) };
        }
        if (ready) yield { type: 'text', text: ready };
      }
      const cited = writer.cited.map(({ id }, i) => ({ number: i + 1, chunkId: id }));
      yield { type: 'done', question: await this.save({ ...question, answer: writer.text.trim() }, cited) };
    } catch (error) {
      if (stop.aborted) return;
      if (!(error instanceof AiError)) this.logger.error(`Gagal menjawab: ${String(error)}`);
      const message = error instanceof AiError ? error.message : 'Something went wrong. Please try again';
      yield { type: 'error', message };
    }
  }
  private async save(data: Prisma.QuestionUncheckedCreateInput, citations: Prisma.CitationCreateManyQuestionInput[]) {
    const saved = await this.prisma.question.create({
      data: { ...data, citations: { create: citations } },
      select: questionSelect,
    });
    return toView(saved);
  }
}
