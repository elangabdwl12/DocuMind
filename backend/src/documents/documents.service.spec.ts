import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { CurrentMembership } from '../common/decorators/current-user.decorator.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { FileStorage } from '../storage/file-storage.js';
import { DocumentsService } from './documents.service.js';
import { CreateDocumentDto, UpdateDocumentDto } from './dto/document.dto.js';
import { READER_UNAVAILABLE } from './reader-client.js';
import { type ReadingQueue, STALE_AFTER_MS } from './reading-queue.js';
import { cleanTags } from './tags.js';

const member: CurrentMembership = { id: 'm1', workspaceId: 'w1', userId: 'u1', role: 'MEMBER' };

function setup(uploadedById: string | null = 'u1') {
  const document = {
    findFirst: vi.fn().mockResolvedValue({ uploadedById }),
    findMany: vi.fn().mockResolvedValue([]),
    updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    deleteMany: vi.fn(),
    update: vi.fn().mockResolvedValue({ id: 'd1', name: 'Lease', uploadedById }),
    delete: vi.fn(),
  };
  const folder = { findFirst: vi.fn().mockResolvedValue({ id: 'f1' }) };
  const storage = { remove: vi.fn(), open: vi.fn().mockResolvedValue(null) };
  const queue = { add: vi.fn() };
  const service = new DocumentsService(
    { document, folder } as unknown as PrismaService,
    storage as unknown as FileStorage,
    queue as unknown as ReadingQueue,
  );
  return { document, folder, storage, queue, service };
}

describe('DocumentsService', () => {
  it('hanya mengubah kolom yang dikirim', async () => {
    const { document, folder, service } = setup();
    const result = await service.update(member, 'd1', { name: 'Lease' });
    expect(document.update.mock.calls[0][0]).toMatchObject({
      where: { id: 'd1', workspaceId: 'w1' },
      data: { name: 'Lease', folderId: undefined, tags: undefined },
    });
    expect(folder.findFirst).not.toHaveBeenCalled();
    expect(result).toEqual({ id: 'd1', name: 'Lease', canManage: true, canRetry: false });
  });

  it('menolak folder milik workspace lain, tetapi boleh keluar dari folder', async () => {
    const { document, folder, service } = setup();
    folder.findFirst.mockResolvedValue(null);
    await expect(service.update(member, 'd1', { folderId: 'asing' })).rejects.toThrow('Folder not found');
    expect(folder.findFirst.mock.calls[0][0].where).toEqual({ id: 'asing', workspaceId: 'w1' });
    expect(document.update).not.toHaveBeenCalled();
    await service.update(member, 'd1', { folderId: null });
    expect(document.update.mock.calls[0][0].data.folderId).toBeNull();
  });

  it('Member tidak bisa menghapus unggahan orang lain, Admin bisa', async () => {
    const { document, storage, service } = setup('u9');
    await expect(service.remove(member, 'd1')).rejects.toThrow('documents they uploaded');
    expect(document.delete).not.toHaveBeenCalled();
    expect(storage.remove).not.toHaveBeenCalled();
    await service.remove({ ...member, role: 'ADMIN' }, 'd1');
    expect(document.delete).toHaveBeenCalledWith({ where: { id: 'd1', workspaceId: 'w1' } });
    expect(storage.remove).toHaveBeenCalledWith('w1', 'd1');
  });

  it('daftar melanjutkan pembacaan yang terputus, tetapi tidak yang masih berjalan', async () => {
    const { document, queue, service } = setup();
    document.findMany.mockResolvedValue([
      { id: 'baru', status: 'READING', readStartedAt: null },
      { id: 'berjalan', status: 'READING', readStartedAt: new Date() },
      { id: 'terputus', status: 'READING', readStartedAt: new Date(Date.now() - STALE_AFTER_MS - 1000) },
      { id: 'siap', status: 'READY', readStartedAt: null },
    ]);
    const rows = await service.list(member);
    expect(queue.add.mock.calls.flat()).toEqual(['baru', 'terputus']);
    expect(rows[0]).not.toHaveProperty('readStartedAt');
  });

  it('dibaca ulang hanya jika gagalnya karena layanan pembaca', async () => {
    const { document, queue, service } = setup();
    document.findFirst.mockResolvedValue({ id: 'd1', uploadedById: 'u1', error: READER_UNAVAILABLE });
    expect((await service.get(member, 'd1')).canRetry).toBe(true);
    await service.retry(member, 'd1');
    expect(document.updateMany.mock.calls[0][0].where).toMatchObject({ status: 'FAILED', error: READER_UNAVAILABLE });
    expect(queue.add).toHaveBeenCalledWith('d1');

    document.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.retry(member, 'd1')).rejects.toThrow('cannot be read again');
    expect(queue.add).toHaveBeenCalledTimes(1);
  });

  it('dokumen workspace lain dijawab 404', async () => {
    const { document, service } = setup();
    document.findFirst.mockResolvedValue(null);
    await expect(service.remove(member, 'asing')).rejects.toThrow('Document not found');
  });
});

describe('label', () => {
  it('membuang spasi, label kosong, dan label kembar', () => {
    expect(cleanTags(['  Legal ', 'legal', '', 'Q3   2026'])).toEqual(['Legal', 'Q3 2026']);
  });
});

const problemsOf = async (dto: new () => object, body: object) =>
  (await validate(plainToInstance(dto, body))).flatMap((e) => Object.values(e.constraints ?? {}));

describe('CreateDocumentDto', () => {
  it.each([
    [{ name: 'Lease', sizeBytes: 10_000_000 }, []],
    [{ name: 'Lease', sizeBytes: 10_000_001 }, ['A PDF can be at most 10 MB']],
    [{ name: 'Lease', sizeBytes: 0 }, ['This file is empty']],
  ])('%j', async (body, expected) => expect(await problemsOf(CreateDocumentDto, body)).toEqual(expected));
});

describe('UpdateDocumentDto', () => {
  const problems = (body: object) => problemsOf(UpdateDocumentDto, body);

  it('menerima isian yang benar', async () => {
    expect(await problems({})).toEqual([]);
    expect(await problems({ name: ' Lease ', folderId: null, tags: ['Legal'] })).toEqual([]);
  });

  it.each([
    [{ name: '   ' }, 'Name is required'],
    [{ name: null }, 'Name is required'],
    [{ tags: null }, 'Labels must be a list'],
    [{ tags: Array(9).fill('a') }, 'A document can have at most 8 labels'],
    [{ tags: ['x'.repeat(25)] }, 'Labels must be at most 24 characters'],
  ])('%j ditolak', async (body, message) => expect(await problems(body)).toContain(message));
});
