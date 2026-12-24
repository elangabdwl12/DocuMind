import { GoneException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CurrentMembership } from '../common/decorators/current-user.decorator.js';
import { generateInviteToken, hashInviteToken, INVITE_TTL_MS, inviteState } from './invite-token.js';

const INVALID = 'This invite link is not valid';
const EXPIRED = 'This invite link has expired. Ask a workspace admin for a new one';
const REVOKED = 'This invite link was revoked. Ask a workspace admin for a new one';

const inviteSelect = {
  id: true,
  role: true,
  expiresAt: true,
  useCount: true,
  createdAt: true,
  invitedBy: { select: { id: true, name: true } },
} as const;

@Injectable()
export class InvitesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Token asli hanya dikembalikan di sini, sekali. Database hanya menyimpan hash-nya. */
  async create(actor: CurrentMembership, now = new Date()) {
    const token = generateInviteToken();
    const invite = await this.prisma.invite.create({
      data: {
        workspaceId: actor.workspaceId,
        invitedById: actor.userId,
        role: 'MEMBER',
        tokenHash: hashInviteToken(token),
        expiresAt: new Date(now.getTime() + INVITE_TTL_MS),
      },
      select: inviteSelect,
    });
    return { ...invite, token };
  }

  /** Daftar tautan yang masih aktif (belum dicabut dan belum kedaluwarsa). */
  listActive(workspaceId: string, now = new Date()) {
    return this.prisma.invite.findMany({
      where: { workspaceId, revokedAt: null, expiresAt: { gt: now } },
      orderBy: { createdAt: 'desc' },
      select: inviteSelect,
    });
  }

  /** Cabut tautan. Dicari dengan workspaceId juga, jadi tautan workspace lain tidak bisa disentuh. */
  async revoke(workspaceId: string, inviteId: string) {
    const { count } = await this.prisma.invite.updateMany({
      where: { id: inviteId, workspaceId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (count === 0) throw new NotFoundException('Invite link not found');
  }

  /** Pratinjau untuk halaman /join/:token: nama workspace dan pengundang. */
  async preview(token: string, userId?: string) {
    const invite = await this.findValid(token);
    const alreadyMember = userId
      ? !!(await this.prisma.membership.findUnique({
          where: { workspaceId_userId: { workspaceId: invite.workspaceId, userId } },
          select: { id: true },
        }))
      : false;
    return {
      workspace: {
        id: invite.workspace.id,
        name: invite.workspace.name,
        memberCount: invite.workspace._count.memberships,
      },
      invitedBy: invite.invitedBy?.name ?? null,
      expiresAt: invite.expiresAt,
      alreadyMember,
    };
  }

  /**
   * Bergabung lewat tautan. Jika sudah menjadi anggota, tidak ada yang berubah (idempoten).
   * Pengecekan masa berlaku diulang di dalam transaksi agar tautan yang dicabut tepat saat itu tidak lolos.
   */
  async accept(token: string, userId: string) {
    const tokenHash = hashInviteToken(token);
    return this.prisma.$transaction(async (tx) => {
      const invite = await tx.invite.findUnique({
        where: { tokenHash },
        select: { id: true, workspaceId: true, role: true, expiresAt: true, revokedAt: true },
      });
      this.assertUsable(invite);

      const existing = await tx.membership.findUnique({
        where: { workspaceId_userId: { workspaceId: invite.workspaceId, userId } },
        select: { id: true },
      });
      if (!existing) {
        await tx.membership.create({ data: { workspaceId: invite.workspaceId, userId, role: invite.role } });
        await tx.invite.update({ where: { id: invite.id }, data: { useCount: { increment: 1 } } });
      }
      return { workspaceId: invite.workspaceId, joined: !existing };
    });
  }

  private async findValid(token: string) {
    const invite = await this.prisma.invite.findUnique({
      where: { tokenHash: hashInviteToken(token) },
      select: {
        workspaceId: true,
        expiresAt: true,
        revokedAt: true,
        invitedBy: { select: { name: true } },
        workspace: { select: { id: true, name: true, _count: { select: { memberships: true } } } },
      },
    });
    this.assertUsable(invite);
    return invite;
  }

  private assertUsable<T extends { expiresAt: Date; revokedAt: Date | null }>(invite: T | null): asserts invite is T {
    if (!invite) throw new NotFoundException(INVALID);
    const state = inviteState(invite);
    if (state === 'expired') throw new GoneException(EXPIRED);
    if (state === 'revoked') throw new GoneException(REVOKED);
  }
}
