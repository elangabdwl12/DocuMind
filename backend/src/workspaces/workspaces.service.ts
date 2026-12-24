import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CurrentMembership } from '../common/decorators/current-user.decorator.js';
import { Prisma, type WorkspaceRole } from '../generated/prisma/client.js';
import { assertCanChangeRole, assertCanRemove, slugify } from './workspace-rules.js';

const memberSelect = {
  id: true,
  role: true,
  joinedAt: true,
  user: { select: { id: true, name: true, email: true, avatarUrl: true } },
} as const;

/** Rem agar satu akun tidak bisa memenuhi database. */
const MAX_OWNED = 20;

/** Urutan tampil anggota: Owner, Admin, lalu Member. */
const ROLE_ORDER: Record<WorkspaceRole, number> = { OWNER: 0, ADMIN: 1, MEMBER: 2 };

@Injectable()
export class WorkspacesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Pembuat workspace otomatis menjadi OWNER (dalam satu transaksi). */
  async create(userId: string, name: string) {
    const owned = await this.prisma.membership.count({ where: { userId, role: 'OWNER' } });
    if (owned >= MAX_OWNED) throw new ConflictException('You can own at most 20 workspaces');
    const slug = `${slugify(name)}-${randomBytes(3).toString('hex')}`;
    const workspace = await this.prisma.workspace.create({
      data: { name, slug, memberships: { create: { userId, role: 'OWNER' } } },
      select: { id: true, name: true, slug: true, createdAt: true },
    });
    return { ...workspace, role: 'OWNER' as WorkspaceRole, memberCount: 1 };
  }

  async listForUser(userId: string) {
    const memberships = await this.prisma.membership.findMany({
      where: { userId },
      orderBy: { joinedAt: 'asc' },
      select: {
        role: true,
        workspace: {
          select: { id: true, name: true, slug: true, createdAt: true, _count: { select: { memberships: true } } },
        },
      },
    });
    return memberships.map(({ role, workspace: { _count, ...w } }) => ({
      ...w,
      role,
      memberCount: _count.memberships,
    }));
  }

  async get(membership: CurrentMembership) {
    const workspace = await this.prisma.workspace.findUniqueOrThrow({
      where: { id: membership.workspaceId },
      select: { id: true, name: true, slug: true, createdAt: true, _count: { select: { memberships: true } } },
    });
    const { _count, ...w } = workspace;
    return { ...w, role: membership.role, memberCount: _count.memberships };
  }

  async rename(membership: CurrentMembership, name: string) {
    await this.prisma.workspace.update({ where: { id: membership.workspaceId }, data: { name } });
    return this.get(membership);
  }

  async listMembers(workspaceId: string) {
    const members = await this.prisma.membership.findMany({
      where: { workspaceId },
      orderBy: { joinedAt: 'asc' },
      select: memberSelect,
    });
    return members.sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role]);
  }

  /**
   * Transaksi Serializable: dua Owner yang saling menurunkan peran secara bersamaan
   * tidak boleh membuat workspace tanpa Owner.
   */
  async changeRole(actor: CurrentMembership, targetUserId: string, newRole: WorkspaceRole) {
    return this.prisma.$transaction(
      async (tx) => {
        const target = await this.findMember(tx, actor.workspaceId, targetUserId);
        if (target.role === newRole) return target;
        const ownerCount = await tx.membership.count({ where: { workspaceId: actor.workspaceId, role: 'OWNER' } });
        assertCanChangeRole({ actorRole: actor.role, targetRole: target.role, newRole, ownerCount });
        return tx.membership.update({ where: { id: target.id }, data: { role: newRole }, select: memberSelect });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  /** Mengeluarkan anggota. Dokumen unggahannya tetap ada dan dikelola Owner atau Admin. */
  async removeMember(actor: CurrentMembership, targetUserId: string) {
    await this.prisma.$transaction(
      async (tx) => {
        const target = await this.findMember(tx, actor.workspaceId, targetUserId);
        const ownerCount = await tx.membership.count({ where: { workspaceId: actor.workspaceId, role: 'OWNER' } });
        assertCanRemove({ actorRole: actor.role, targetRole: target.role, ownerCount });
        await tx.membership.delete({ where: { id: target.id } });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  private async findMember(tx: Prisma.TransactionClient, workspaceId: string, userId: string) {
    const member = await tx.membership.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
      select: memberSelect,
    });
    if (!member) throw new NotFoundException('Member not found in this workspace');
    return member;
  }
}
