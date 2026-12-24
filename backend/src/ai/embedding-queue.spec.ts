import type { PrismaService } from '../prisma/prisma.service.js';
import type { AiConnectionService } from './ai-connection.service.js';
import { EmbeddingQueue } from './embedding-queue.js';
import { AiError, type Gemini } from './gemini.js';

const sleep = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock('node:timers/promises', () => ({ setTimeout: sleep }));

const CHUNK = { id: 'c1', text: 'Rent is due monthly', name: 'Lease' };

function setup() {
  const prisma = {
    $queryRaw: vi.fn().mockResolvedValueOnce([CHUNK]).mockResolvedValue([]),
    $executeRaw: vi.fn(),
    aiConnection: { updateMany: vi.fn(), count: vi.fn().mockResolvedValue(1) },
  };
  const connections = { openKey: vi.fn().mockResolvedValue('kunci') };
  const gemini = { embed: vi.fn().mockResolvedValue([[0.1, 0.2]]) };
  const queue = new EmbeddingQueue(
    prisma as unknown as PrismaService,
    connections as unknown as AiConnectionService,
    gemini as unknown as Gemini,
  );
  const reported = () => prisma.aiConnection.updateMany.mock.calls.map(([{ data }]) => data.error);
  return { prisma, connections, gemini, queue, reported };
}

describe('EmbeddingQueue', () => {
  beforeEach(() => sleep.mockClear());

  it('menghitung semua potongan beserta nama dokumennya, lalu menghapus catatan masalah', async () => {
    const { prisma, gemini, queue, reported } = setup();
    await queue.run('w1');
    expect(gemini.embed).toHaveBeenCalledExactlyOnceWith('kunci', ['title: Lease | text: Rent is due monthly']);
    expect(prisma.$executeRaw.mock.calls[0].slice(1)).toEqual([['c1'], ['[0.1,0.2]']]);
    expect(reported()).toEqual([null]);
  });

  it('tidak melakukan apa-apa tanpa kunci', async () => {
    const { connections, gemini, queue, reported } = setup();
    connections.openKey.mockResolvedValue(null);
    await queue.run('w1');
    expect(gemini.embed).not.toHaveBeenCalled();
    expect(reported()).toEqual([]);
  });

  it('menunggu saat batas per menit tercapai, lalu melanjutkan', async () => {
    const { prisma, gemini, queue, reported } = setup();
    prisma.$queryRaw.mockReset().mockResolvedValueOnce([CHUNK]).mockResolvedValueOnce([CHUNK]).mockResolvedValue([]);
    gemini.embed.mockRejectedValueOnce(new AiError('limit', true));
    await queue.run('w1');
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(reported()).toEqual([null]);
  });

  it('berhenti dan mencatat alasannya: langsung jika kunci ditolak, setelah tiga kali jika batas tetap habis', async () => {
    const wrong = setup();
    wrong.gemini.embed.mockRejectedValue(new AiError('bad key'));
    await wrong.queue.run('w1');
    expect(sleep).not.toHaveBeenCalled();
    expect(wrong.reported()).toEqual(['bad key']);

    const empty = setup();
    empty.prisma.$queryRaw.mockReset().mockResolvedValue([CHUNK]);
    empty.gemini.embed.mockRejectedValue(new AiError('limit', true));
    await empty.queue.run('w1');
    expect(sleep).toHaveBeenCalledTimes(3);
    expect(empty.reported()).toEqual(['limit']);
  });

  it('satu workspace hanya punya satu putaran, dan yang baru gagal tidak langsung diulang', async () => {
    const { prisma, connections, queue } = setup();
    queue.add('w1');
    queue.add('w1');
    expect(connections.openKey).toHaveBeenCalledTimes(1);
    prisma.aiConnection.count.mockResolvedValue(0);
    await queue.resume('w2');
    expect(connections.openKey).toHaveBeenCalledTimes(1);
  });
});
