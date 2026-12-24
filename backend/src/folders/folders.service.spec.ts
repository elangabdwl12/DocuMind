import type { CurrentMembership } from '../common/decorators/current-user.decorator.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { FoldersService } from './folders.service.js';

const member: CurrentMembership = { id: 'm1', workspaceId: 'w1', userId: 'u1', role: 'MEMBER' };
const row = { id: 'f1', name: 'Contracts', createdById: 'u1', _count: { documents: 2 } };

function setup() {
  const folder = {
    findMany: vi.fn().mockResolvedValue([row, { ...row, id: 'f2', createdById: 'u9' }]),
    findFirst: vi.fn().mockResolvedValue(null),
    count: vi.fn().mockResolvedValue(0),
    create: vi.fn().mockResolvedValue(row),
    update: vi.fn().mockResolvedValue(row),
    delete: vi.fn(),
  };
  return { folder, service: new FoldersService({ folder } as unknown as PrismaService) };
}

describe('FoldersService', () => {
  it('daftar menyertakan jumlah dokumen dan hak ubah', async () => {
    const { service } = setup();
    expect(await service.list(member)).toEqual([
      { id: 'f1', name: 'Contracts', documentCount: 2, canManage: true },
      { id: 'f2', name: 'Contracts', documentCount: 2, canManage: false },
    ]);
  });

  it('menolak nama yang sama walau huruf besarnya berbeda', async () => {
    const { folder, service } = setup();
    folder.findFirst.mockResolvedValue({ id: 'f1' });
    await expect(service.create(member, 'contracts')).rejects.toThrow('already exists');
    expect(folder.findFirst.mock.calls[0][0].where.name).toEqual({ equals: 'contracts', mode: 'insensitive' });
    expect(folder.create).not.toHaveBeenCalled();
  });

  it('menolak folder ke-101', async () => {
    const { folder, service } = setup();
    folder.count.mockResolvedValue(100);
    await expect(service.create(member, 'Baru')).rejects.toThrow('100 folders');
  });

  it('Member tidak bisa menghapus folder orang lain, dan id asing dijawab 404', async () => {
    const { folder, service } = setup();
    await expect(service.remove(member, 'asing')).rejects.toThrow('Folder not found');
    folder.findFirst.mockResolvedValue({ createdById: 'u9' });
    await expect(service.remove(member, 'f2')).rejects.toThrow('Members can only change folders they created');
    expect(folder.delete).not.toHaveBeenCalled();
    await service.remove({ ...member, role: 'ADMIN' }, 'f2');
    expect(folder.delete).toHaveBeenCalledWith({ where: { id: 'f2', workspaceId: 'w1' } });
  });
});
