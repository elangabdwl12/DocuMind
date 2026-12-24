import { GoneException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service.js';
import { hashInviteToken, INVITE_TTL_MS, inviteState } from './invite-token.js';
import { InvitesService } from './invites.service.js';

function setup() {
  const tx = {
    invite: { findUnique: vi.fn(), update: vi.fn() },
    membership: { findUnique: vi.fn(), create: vi.fn() },
  };
  const prisma = {
    invite: { create: vi.fn(), updateMany: vi.fn(), findUnique: vi.fn(), findMany: vi.fn() },
    membership: { findUnique: vi.fn() },
    $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  return { tx, prisma, service: new InvitesService(prisma as unknown as PrismaService) };
}

const actor = { id: 'm1', workspaceId: 'w1', userId: 'u1', role: 'ADMIN' as const };
const future = () => new Date(Date.now() + 60_000);

describe('InvitesService', () => {
  it('menyimpan hash token (bukan token asli) dan kedaluwarsa 7 hari', async () => {
    const { prisma, service } = setup();
    prisma.invite.create.mockImplementation(({ data }: { data: object }) => ({ id: 'i1', ...data }));
    const now = new Date('2026-12-20T00:00:00Z');
    const result = await service.create(actor, now);

    const data = prisma.invite.create.mock.calls[0][0].data;
    expect(result.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(data.tokenHash).toBe(hashInviteToken(result.token));
    expect(data).not.toHaveProperty('token');
    expect(data.expiresAt.getTime() - now.getTime()).toBe(INVITE_TTL_MS);
    expect(data.role).toBe('MEMBER');
  });

  it('menerima undangan aktif: user bergabung sebagai MEMBER', async () => {
    const { tx, service } = setup();
    tx.invite.findUnique.mockResolvedValue({
      id: 'i1',
      workspaceId: 'w1',
      role: 'MEMBER',
      expiresAt: future(),
      revokedAt: null,
    });
    tx.membership.findUnique.mockResolvedValue(null);
    const result = await service.accept('t'.repeat(43), 'u2');
    expect(tx.membership.create).toHaveBeenCalledWith({ data: { workspaceId: 'w1', userId: 'u2', role: 'MEMBER' } });
    expect(tx.invite.update).toHaveBeenCalledWith({ where: { id: 'i1' }, data: { useCount: { increment: 1 } } });
    expect(result).toEqual({ workspaceId: 'w1', joined: true });
  });

  it('tidak membuat keanggotaan ganda jika user sudah anggota', async () => {
    const { tx, service } = setup();
    tx.invite.findUnique.mockResolvedValue({
      id: 'i1',
      workspaceId: 'w1',
      role: 'MEMBER',
      expiresAt: future(),
      revokedAt: null,
    });
    tx.membership.findUnique.mockResolvedValue({ id: 'm9' });
    const result = await service.accept('t'.repeat(43), 'u2');
    expect(tx.membership.create).not.toHaveBeenCalled();
    expect(result.joined).toBe(false);
  });

  it('menolak undangan kedaluwarsa (410)', async () => {
    const { tx, service } = setup();
    tx.invite.findUnique.mockResolvedValue({
      id: 'i1',
      workspaceId: 'w1',
      role: 'MEMBER',
      expiresAt: new Date(0),
      revokedAt: null,
    });
    await expect(service.accept('t'.repeat(43), 'u2')).rejects.toThrow(GoneException);
    expect(tx.membership.create).not.toHaveBeenCalled();
  });

  it('menolak undangan yang dicabut (410)', async () => {
    const { tx, service } = setup();
    tx.invite.findUnique.mockResolvedValue({
      id: 'i1',
      workspaceId: 'w1',
      role: 'MEMBER',
      expiresAt: future(),
      revokedAt: new Date(),
    });
    await expect(service.accept('t'.repeat(43), 'u2')).rejects.toThrow('was revoked');
  });

  it('menolak token yang tidak dikenal (404)', async () => {
    const { tx, service } = setup();
    tx.invite.findUnique.mockResolvedValue(null);
    await expect(service.accept('t'.repeat(43), 'u2')).rejects.toThrow(NotFoundException);
  });

  it('mencabut hanya tautan milik workspace yang sama', async () => {
    const { prisma, service } = setup();
    prisma.invite.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.revoke('w1', 'invite-workspace-lain')).rejects.toThrow(NotFoundException);
    expect(prisma.invite.updateMany.mock.calls[0][0].where).toMatchObject({
      id: 'invite-workspace-lain',
      workspaceId: 'w1',
    });
  });
});

describe('inviteState', () => {
  const now = new Date('2026-12-20T00:00:00Z');
  it('membedakan aktif, kedaluwarsa, dan dicabut', () => {
    expect(inviteState({ expiresAt: new Date('2026-12-21'), revokedAt: null }, now)).toBe('active');
    expect(inviteState({ expiresAt: now, revokedAt: null }, now)).toBe('expired');
    expect(inviteState({ expiresAt: new Date('2026-12-21'), revokedAt: now }, now)).toBe('revoked');
  });
});
