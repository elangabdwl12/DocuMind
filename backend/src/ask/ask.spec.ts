import { HttpException } from '@nestjs/common';
import type { AiBudget } from '../ai/ai-budget.js';
import { type AiConnectionService } from '../ai/ai-connection.service.js';
import { AiError, type Gemini } from '../ai/gemini.js';
import type { CurrentMembership } from '../common/decorators/current-user.decorator.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { Passage, SearchService } from '../search/search.service.js';
import { CitationWriter, withoutMarkers } from './citations.js';
import { answerRequest, languageOf } from './prompts.js';
import { type AskEvent, QuestionsService } from './questions.service.js';
import { toSummary } from './summary.service.js';

const passage = (id: string): Passage => ({ id, page: 4, text: `Isi ${id}`, document: { id: 'd1', name: 'Lease' } });
const maya = { workspaceId: 'w1', userId: 'u1', role: 'OWNER' } as CurrentMembership;

describe('CitationWriter', () => {
  const write = (parts: string[]) => {
    const writer = new CitationWriter(['a', 'b', 'c']);
    return { shown: parts.map((p) => writer.push(p)), writer };
  };

  it('mengurutkan ulang nomor sumber, juga jika penandanya terpotong di antara dua kiriman', () => {
    const { shown, writer } = write(['Yes [', '3', '], with a fee [1, 3', '].']);
    expect(shown).toEqual(['Yes ', '', '[1], with a fee ', '[2][1].']);
    expect(writer.cited).toEqual(['c', 'a']);
  });

  it('membuang nomor yang tidak ada di daftar', () => {
    const { writer } = write(['No [0][9]. Law [2026] applies.']);
    expect(writer.text).toBe('No . Law  applies.');
    expect(writer.cited).toEqual([]);
  });
});

describe('answerRequest', () => {
  it('memisahkan aturan dari isi dokumen, dan nomor lama tidak ikut terkirim', () => {
    const { system, turns } = answerRequest('And the fee?', [passage('a')], [{ text: 'Leave?', answer: 'Yes [1].' }]);
    expect(system).not.toContain('Isi a');
    expect(turns.map((t) => t.role)).toEqual(['user', 'model', 'user']);
    expect(turns[1].text).toBe('Yes .');
    expect(turns[2].text).toContain('[1] Lease, page 4\nIsi a');
    expect(withoutMarkers('a[1][2, 3]')).toBe('a');
  });
});

describe('languageOf', () => {
  it.each([
    ['Siapa juara piala dunia?', 'id'],
    ['berapa harga di Employee handbook 2026', 'id'],
    ['Who won the world cup?', 'en'],
    ['What is the price in Perjanjian pemasok 2027?', 'en'],
    ['Wie hoch ist die Miete?', null],
    ['Perjanjian pemasok 2027', null],
  ])('%s: %s', (question, expected) => {
    expect(languageOf(question)).toBe(expected);
  });

  it('nama bahasanya disebut di akhir permintaan, setelah isi dokumen', () => {
    expect(answerRequest('Siapa juara?', [], []).turns.at(-1)!.text).toMatch(/whole answer in Indonesian.*\)$/);
  });
});

describe('toSummary', () => {
  it('membuang fakta yang sumbernya tidak ada', () => {
    const reply = {
      summary: ' A lease. ',
      facts: [
        { label: 'Rent', value: '$4,200', passage: 1 },
        { label: 'Karangan', value: '?', passage: 7 },
      ],
      questions: ['1', '2', '3', '4'],
    };
    expect(toSummary(reply, 'en', [{ id: 'a', page: 3 }])).toEqual({
      lang: 'en',
      text: 'A lease.',
      facts: [{ label: 'Rent', value: '$4,200', chunkId: 'a', page: 3 }],
      questions: ['1', '2', '3'],
    });
  });
});

describe('QuestionsService', () => {
  function setup(parts: string[], failure?: Error) {
    const question = {
      findFirst: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
      create: vi.fn().mockResolvedValue({ id: 'q1', citations: [] }),
    };
    const prisma = { question, document: { count: vi.fn().mockResolvedValue(1) } };
    const connections = { openKey: vi.fn().mockResolvedValue('kunci') };
    const search = { passagesFor: vi.fn().mockResolvedValue([passage('a'), passage('b')]) };
    const gemini = {
      async *write() {
        await Promise.resolve();
        yield* parts;
        if (failure) throw failure;
      },
    };
    const budget = { spend: vi.fn() };
    const service = new QuestionsService(
      prisma as unknown as PrismaService,
      connections as unknown as AiConnectionService,
      search as unknown as SearchService,
      gemini as unknown as Gemini,
      budget as unknown as AiBudget,
    );
    const ask = async (stop = new AbortController().signal) => {
      const dto = { text: 'Can we leave?' };
      const events: AskEvent[] = [];
      for await (const e of service.answer(maya, null, dto, await service.start(maya, null, dto), stop)) events.push(e);
      return events;
    };
    return { question, prisma, connections, search, budget, service, ask };
  }

  it('mengirim sumber sebelum teks yang mengutipnya, lalu menyimpan hanya sumber yang dikutip', async () => {
    const { question, ask } = setup(['Yes, ', 'after a year [2].']);
    const events = await ask();
    expect(events.map((e) => e.type)).toEqual(['text', 'source', 'text', 'done']);
    expect(events[1]).toMatchObject({ source: { number: 1, chunkId: 'b', page: 4 } });
    expect(question.create.mock.calls[0][0].data).toMatchObject({
      answer: 'Yes, after a year [1].',
      citations: { create: [{ number: 1, chunkId: 'b' }] },
    });
  });

  it('jawaban yang gagal atau dihentikan tidak disimpan', async () => {
    const failed = setup(['Yes'], new AiError('Gemini did not answer', true));
    expect((await failed.ask()).at(-1)).toEqual({ type: 'error', message: 'Gemini did not answer' });
    const stopped = setup(['Yes'], new AiError('Gemini did not answer', true));
    expect((await stopped.ask(AbortSignal.abort())).map((e) => e.type)).toEqual(['text']);
    expect(failed.question.create).not.toHaveBeenCalled();
    expect(stopped.question.create).not.toHaveBeenCalled();
  });

  it('demo online: pertanyaan contoh dijawab dari yang tersimpan, tanpa memakai jatah AI', async () => {
    const { question, connections, budget, service } = setup([]);
    const chunk = { ...passage('a') };
    question.findFirst.mockResolvedValue({ answer: 'Yes [1].', citations: [{ number: 1, chunk }] });
    const visitor = { sessionId: 's1', visitorId: 'v1', aiAllowed: false };
    const dto = { text: 'can we leave?' };
    const context = await service.start(maya, visitor, dto);
    const events: AskEvent[] = [];
    for await (const e of service.answer(maya, visitor, dto, context, new AbortController().signal)) events.push(e);
    expect(events.map((e) => e.type)).toEqual(['done']);
    expect(question.create.mock.calls[0][0].data).toMatchObject({
      sessionId: 's1',
      answer: 'Yes [1].',
      citations: { create: [{ number: 1, chunkId: 'a' }] },
    });
    expect(budget.spend).not.toHaveBeenCalled();
    expect(connections.openKey).not.toHaveBeenCalled();
  });

  it('demo online: pengunjung hanya melihat dan menghapus pertanyaan sesinya sendiri', async () => {
    const { prisma, question, service } = setup([]);
    const visitor = { sessionId: 's1', visitorId: 'v1', aiAllowed: true };
    await service.list(maya, visitor);
    expect(question.findMany.mock.calls[0][0].where.OR).toEqual([{ sessionId: null }, { sessionId: 's1' }]);
    const deleteMany = vi.fn();
    Object.assign(prisma.question, { deleteMany });
    await service.clear(maya, visitor);
    expect(deleteMany.mock.calls[0][0].where).toMatchObject({ userId: maya.userId, sessionId: 's1' });
  });

  it('menolak sebelum menjawab: dokumen workspace lain, jatah habis, belum terhubung, atau belum ada teks', async () => {
    const dto = { text: 'Can we leave?', documentId: 'd9' };
    const { prisma, connections, search, budget, service } = setup([]);
    prisma.document.count.mockResolvedValueOnce(0);
    await expect(service.start(maya, null, dto)).rejects.toMatchObject({ status: 404 });
    budget.spend.mockRejectedValueOnce(new HttpException('Try again tomorrow', 429));
    await expect(service.start(maya, null, dto)).rejects.toMatchObject({ status: 429 });
    connections.openKey.mockResolvedValueOnce(null);
    await expect(service.start(maya, null, dto)).rejects.toMatchObject({ status: 409 });
    connections.openKey.mockRejectedValueOnce(new AiError('Enter it again'));
    await expect(service.start(maya, null, dto)).rejects.toMatchObject({ status: 503, message: 'Enter it again' });
    search.passagesFor.mockResolvedValueOnce([]);
    await expect(service.start(maya, null, dto)).rejects.toMatchObject({ status: 409 });
  });
});
