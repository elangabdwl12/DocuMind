import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { CurrentMembership } from '../common/decorators/current-user.decorator.js';
import { WorkspacesService } from './workspaces.service.js';

function setup() {
  const tx = {
    membership: { findUnique: vi.fn(), count: vi.fn(), update: vi.fn(), delete: vi.fn() },
  };
  const prisma = {
    workspace: { create: vi.fn() },
    membership: { count: vi.fn().mockResolvedValue(0) },
    $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  return { tx, prisma, service: new WorkspacesService(prisma as unknown as PrismaService) };
}

const owner: CurrentMembership = { id: 'm1', workspaceId: 'w1', userId: 'u1', role: 'OWNER' };
const member = { id: 'm2', role: 'MEMBER', user: { id: 'u2', name: 'Dimas' } };

describe('WorkspacesService', () => {
  it('pembuat workspace menjadi OWNER dan slug diberi akhiran acak', async () => {
    const { prisma, service } = setup();
    prisma.workspace.create.mockImplementation(({ data }: { data: { slug: string } }) => ({ id: 'w9', ...data }));
    const result = await service.create('u1', 'Studio Baru');
    const data = prisma.workspace.create.mock.calls[0][0].data;
    expect(data.memberships).toEqual({ create: { userId: 'u1', role: 'OWNER' } });
    expect(data.slug).toMatch(/^studio-baru-[0-9a-f]{6}$/);
    expect(result.role).toBe('OWNER');
  });

  it('menolak workspace baru jika sudah memiliki 20', async () => {
    const { prisma, service } = setup();
    prisma.membership.count.mockResolvedValue(20);
    await expect(service.create('u1', 'Studio')).rejects.toThrow('at most 20 workspaces');
  });

  it('mengubah peran anggota yang ada', async () => {
    const { tx, service } = setup();
    tx.membership.findUnique.mockResolvedValue(member);
    tx.membership.count.mockResolvedValue(1);
    await service.changeRole(owner, 'u2', 'ADMIN');
    expect(tx.membership.update).toHaveBeenCalledWith(expect.objectContaining({ data: { role: 'ADMIN' } }));
  });

  it('404 jika target bukan anggota workspace ini', async () => {
    const { tx, service } = setup();
    tx.membership.findUnique.mockResolvedValue(null);
    await expect(service.changeRole(owner, 'orang-lain', 'ADMIN')).rejects.toThrow(NotFoundException);
  });

  it('menolak Owner terakhir menurunkan dirinya sendiri', async () => {
    const { tx, service } = setup();
    tx.membership.findUnique.mockResolvedValue({ id: 'm1', role: 'OWNER', user: { id: 'u1', name: 'Rina' } });
    tx.membership.count.mockResolvedValue(1);
    await expect(service.changeRole(owner, 'u1', 'MEMBER')).rejects.toThrow(BadRequestException);
    expect(tx.membership.update).not.toHaveBeenCalled();
  });

  it('mengeluarkan anggota menghapus keanggotaannya saja', async () => {
    const { tx, service } = setup();
    tx.membership.findUnique.mockResolvedValue(member);
    tx.membership.count.mockResolvedValue(1);
    await service.removeMember(owner, 'u2');
    expect(tx.membership.delete).toHaveBeenCalledWith({ where: { id: 'm2' } });
  });
});
