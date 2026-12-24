import type { PrismaService } from '../prisma/prisma.service.js';
import type { EmbeddingQueue } from '../ai/embedding-queue.js';
import type { ReaderClient, ReadResult } from './reader-client.js';
import { ReadingQueue } from './reading-queue.js';

const GOOD: ReadResult = { pageCount: 2, chunks: [{ page: 2, text: 'Rent', rects: [[0, 0, 1, 0.1]] }] };

function setup(result: ReadResult = GOOD) {
  const document = {
    updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    findUniqueOrThrow: vi.fn().mockResolvedValue({ workspaceId: 'w1' }),
    updateManyAndReturn: vi.fn().mockResolvedValue([{ uploadedById: 'u1' }]),
  };
  const chunk = { deleteMany: vi.fn(), createMany: vi.fn() };
  const notification = { upsert: vi.fn() };
  const prisma = { document, chunk, notification, $transaction: (run: (tx: unknown) => unknown) => run(prisma) };
  const reader = { read: vi.fn().mockResolvedValue(result) };
  const embeddings = { add: vi.fn() };
  const queue = new ReadingQueue(
    prisma as unknown as PrismaService,
    reader as unknown as ReaderClient,
    embeddings as unknown as EmbeddingQueue,
  );
  return { document, chunk, notification, reader, embeddings, queue };
}

describe('ReadingQueue', () => {
  it('menyimpan potongan berurutan, menandai siap, dan memberi tahu pengunggah', async () => {
    const { document, chunk, notification, embeddings, queue } = setup();
    await queue.read('d1');
    expect(embeddings.add).toHaveBeenCalledWith('w1');
    expect(document.updateManyAndReturn.mock.calls[0][0].data).toEqual({ status: 'READY', error: null, pageCount: 2 });
    expect(chunk.createMany.mock.calls[0][0].data).toEqual([
      { page: 2, text: 'Rent', rects: [[0, 0, 1, 0.1]], position: 0, workspaceId: 'w1', documentId: 'd1' },
    ]);
    expect(notification.upsert.mock.calls[0][0].create).toEqual({ workspaceId: 'w1', userId: 'u1', documentId: 'd1' });
  });

  it('menyimpan alasan gagal beserta jumlah halamannya', async () => {
    const { document, chunk, notification, queue } = setup({ error: 'Scanned', pageCount: 3 });
    await queue.read('d1');
    expect(document.updateManyAndReturn.mock.calls[0][0].data).toEqual({
      status: 'FAILED',
      error: 'Scanned',
      pageCount: 3,
    });
    expect(chunk.createMany).not.toHaveBeenCalled();
    expect(notification.upsert).toHaveBeenCalled();
  });

  it('tidak membaca dokumen yang sudah diklaim proses lain', async () => {
    const { document, reader, queue } = setup();
    document.updateMany.mockResolvedValue({ count: 0 });
    await queue.read('d1');
    expect(reader.read).not.toHaveBeenCalled();
  });

  it('hasil dibuang jika dokumennya dihapus saat dibaca', async () => {
    const { document, chunk, notification, queue } = setup();
    document.updateManyAndReturn.mockResolvedValue([]);
    await queue.read('d1');
    expect(chunk.createMany).not.toHaveBeenCalled();
    expect(notification.upsert).not.toHaveBeenCalled();
  });

  it('membaca paling banyak dua sekaligus, dan satu kegagalan tidak menghentikan antrean', async () => {
    const { reader, queue } = setup();
    const finish: ((fail?: boolean) => void)[] = [];
    reader.read.mockImplementation(
      () => new Promise((done, fail) => finish.push((broken) => (broken ? fail(new Error('x')) : done(GOOD)))),
    );
    for (const id of ['a', 'b', 'c', 'c']) queue.add(id);
    await vi.waitFor(() => expect(finish).toHaveLength(2));
    finish[0](true);
    await vi.waitFor(() => expect(finish).toHaveLength(3));
    finish[1]();
    finish[2]();
    expect(reader.read.mock.calls.map(([, id]) => id)).toEqual(['a', 'b', 'c']);
  });
});
