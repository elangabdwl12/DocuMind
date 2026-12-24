import type { Request } from 'express';
import { Readable } from 'node:stream';
import type { CurrentMembership } from '../common/decorators/current-user.decorator.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { FileStorage } from '../storage/file-storage.js';
import type { DocumentsService } from './documents.service.js';
import type { ReadingQueue } from './reading-queue.js';
import { UploadsService } from './uploads.service.js';

const member: CurrentMembership = { id: 'm1', workspaceId: 'w1', userId: 'u1', role: 'MEMBER' };
const PDF = Buffer.from('%PDF-1.7 isi');

function upload(data: Buffer, length = data.length) {
  return Object.assign(Readable.from([data]), { headers: { 'content-length': String(length) } }) as unknown as Request;
}

function setup({ used = 0, count = 0 } = {}) {
  const document = {
    aggregate: vi.fn().mockResolvedValue({ _count: count, _sum: { sizeBytes: used } }),
    create: vi.fn().mockResolvedValue({ id: 'd1' }),
    findFirst: vi.fn().mockResolvedValue({ sizeBytes: PDF.length }),
    updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    deleteMany: vi.fn(),
  };
  const prisma = { document, $queryRaw: vi.fn(), $transaction: (run: (tx: unknown) => unknown) => run(prisma) };
  const documents = { assertFolder: vi.fn(), get: vi.fn().mockResolvedValue({ id: 'd1' }) };
  const storage = { save: vi.fn(), remove: vi.fn() };
  const queue = { add: vi.fn() };
  const service = new UploadsService(
    prisma as unknown as PrismaService,
    documents as unknown as DocumentsService,
    storage as unknown as FileStorage,
    queue as unknown as ReadingQueue,
  );
  return { document, documents, storage, queue, service };
}

describe('izin unggah', () => {
  it('mencatat dokumen atas nama pengunggah di folder yang dipilih', async () => {
    const { document, documents, service } = setup({ used: 99_000_000 });
    await service.create(member, { name: 'Lease', sizeBytes: 1_000_000, folderId: 'f1' });
    expect(documents.assertFolder).toHaveBeenCalledWith('w1', 'f1');
    expect(document.create.mock.calls[0][0].data).toEqual({
      workspaceId: 'w1',
      uploadedById: 'u1',
      folderId: 'f1',
      name: 'Lease',
      sizeBytes: 1_000_000,
    });
  });

  it.each([
    [{ used: 99_000_001 }, '100 MB of storage'],
    [{ count: 500 }, '500 documents'],
  ])('ditolak saat workspace penuh: %j', async (state, message) => {
    const { document, service } = setup(state);
    await expect(service.create(member, { name: 'Lease', sizeBytes: 1_000_000 })).rejects.toThrow(message);
    expect(document.create).not.toHaveBeenCalled();
  });
});

describe('menerima berkas', () => {
  it('menyimpan PDF lalu memasukkannya ke antrean baca', async () => {
    const { document, storage, queue, service } = setup();
    await service.receive(member, 'd1', upload(PDF));
    expect(document.findFirst.mock.calls[0][0].where).toEqual({
      id: 'd1',
      workspaceId: 'w1',
      uploadedById: 'u1',
      status: 'UPLOADING',
    });
    expect(storage.save).toHaveBeenCalledWith('w1', 'd1', PDF);
    expect(queue.add).toHaveBeenCalledWith('d1');
  });

  const cut = () => {
    const request = new Readable({ read: () => {} });
    setImmediate(() => request.destroy(new Error('aborted')));
    return Object.assign(request, { headers: { 'content-length': String(PDF.length) } }) as unknown as Request;
  };
  it.each([
    ['bukan PDF', () => upload(Buffer.from('<html></html')), 'not a real PDF'],
    ['ukuran tidak sesuai izin', () => upload(PDF, PDF.length + 1), 'changed while it was being uploaded'],
    ['koneksi putus', cut, 'interrupted'],
  ])('%s: ditolak dan catatannya dihapus', async (_, request, message) => {
    const { document, storage, queue, service } = setup();
    await expect(service.receive(member, 'd1', request())).rejects.toThrow(message);
    expect(document.deleteMany).toHaveBeenCalled();
    expect(storage.save).not.toHaveBeenCalled();
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('dokumen yang dihapus saat berkasnya dikirim tidak meninggalkan berkas', async () => {
    const { document, storage, queue, service } = setup();
    document.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.receive(member, 'd1', upload(PDF))).rejects.toThrow('Document not found');
    expect(storage.remove).toHaveBeenCalledWith('w1', 'd1');
    expect(queue.add).not.toHaveBeenCalled();
  });
});
