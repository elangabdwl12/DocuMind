import type { AiConnectionService } from '../ai/ai-connection.service.js';
import { AiError, type Gemini } from '../ai/gemini.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { combine, toParts, toWords } from './combine.js';
import { SearchService } from './search.service.js';

describe('toWords', () => {
  it.each([
    ['Cancel  early, cancel!', ['cancel', 'early']],
    ['Rp18.000 (5%)', ['rp18.000', '5%']],
    ['a "???" %_', []],
  ])('%s', (query, words) => expect(toWords(query)).toEqual(words));
});

describe('combine', () => {
  it('mendahulukan potongan yang ditemukan kedua cara, dan mencatat caranya', () => {
    expect(combine(['a', 'b'], ['c', 'b'], 10)).toEqual([
      { id: 'b', match: 'both' },
      { id: 'a', match: 'words' },
      { id: 'c', match: 'meaning' },
    ]);
    expect(combine(['a', 'b'], ['c'], 1)).toHaveLength(1);
  });
});

describe('toParts', () => {
  it.each([
    [
      'How much did Lantern pay, and how fast do they have to pay?',
      ['How much did Lantern pay', 'how fast do they have to pay?'],
    ],
    ['Berapa luas kantor dan kapan polisnya habis?', ['Berapa luas kantor', 'kapan polisnya habis?']],
    ['Are laptops and cameras covered?', []],
    ['What is the monthly rent?', []],
  ])('%s', (question, parts) => expect(toParts(question)).toEqual(parts));
});

// SQL-nya diuji dengan PostgreSQL sungguhan di e2e/tests/search.spec.ts.
describe('SearchService', () => {
  function setup() {
    const chunk = (id: string) => ({ id, page: 1, text: id, document: { id: 'd1', name: 'Lease' } });
    const prisma = {
      $queryRaw: vi.fn().mockResolvedValue([{ id: 'kata' }]),
      chunk: { findMany: vi.fn().mockResolvedValue([chunk('kata')]) },
    };
    const connections = { openKey: vi.fn().mockResolvedValue('kunci') };
    const gemini = { embed: vi.fn() };
    const service = new SearchService(
      prisma as unknown as PrismaService,
      connections as unknown as AiConnectionService,
      gemini as unknown as Gemini,
    );
    return { prisma, connections, gemini, service };
  }

  it('tetap memberi hasil kata saat Gemini bermasalah, beserta alasannya', async () => {
    const { gemini, service } = setup();
    gemini.embed.mockRejectedValue(new AiError('Gemini did not answer', true));
    const { results, notice } = await service.search('w1', { q: 'sewa' });
    expect(results).toMatchObject([{ id: 'kata', match: 'words' }]);
    expect(notice).toBe('Gemini did not answer');
  });

  it('tidak memanggil Gemini untuk kata persis atau tanpa kunci', async () => {
    const { connections, gemini, service } = setup();
    await service.search('w1', { q: 'sewa', mode: 'words' });
    connections.openKey.mockResolvedValue(null);
    expect((await service.search('w1', { q: 'sewa' })).notice).toBeNull();
    expect(gemini.embed).not.toHaveBeenCalled();
  });

  it('bahan jawaban memuat yang terdekat dari tiap bagian pertanyaan', async () => {
    const { prisma, gemini, service } = setup();
    gemini.embed.mockResolvedValue([[1], [2], [3]]);
    const near = (prefix: string) => Array.from({ length: 30 }, (_, i) => ({ id: `${prefix}${i}`, similarity: 0.7 }));
    prisma.$queryRaw
      .mockResolvedValueOnce(near('utuh'))
      .mockResolvedValueOnce(near('a'))
      .mockResolvedValueOnce(near('b'));
    await service.passagesFor('w1', 'kunci', 'Berapa luas kantor, dan kapan polisnya habis?', null, ['lama']);
    const { where } = prisma.chunk.findMany.mock.calls[0][0] as {
      where: { OR: [{ id: { in: string[] } }] };
    };
    const sent = where.OR[0].id.in;
    expect(sent).toHaveLength(13);
    expect(sent).toEqual(expect.arrayContaining(['a0', 'a2', 'b0', 'b2', 'utuh0', 'lama']));
  });
});
