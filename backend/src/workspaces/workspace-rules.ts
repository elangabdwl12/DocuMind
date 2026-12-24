import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { WorkspaceRole } from '../generated/prisma/enums.js';

/**
 * Aturan perubahan peran dan pengeluaran anggota. Dipisah sebagai fungsi murni agar mudah dites.
 * - Hanya OWNER yang boleh mengubah peran OWNER lain atau mengangkat seseorang menjadi OWNER.
 * - ADMIN boleh mengatur ADMIN dan MEMBER.
 * - Workspace minimal punya satu OWNER.
 */
export function assertCanChangeRole(input: {
  actorRole: WorkspaceRole;
  targetRole: WorkspaceRole;
  newRole: WorkspaceRole;
  ownerCount: number;
}) {
  const { actorRole, targetRole, newRole, ownerCount } = input;
  if (actorRole === 'MEMBER') throw new ForbiddenException('Only Owners and Admins can change roles');
  if (actorRole !== 'OWNER' && (targetRole === 'OWNER' || newRole === 'OWNER')) {
    throw new ForbiddenException('Only an Owner can change an Owner role');
  }
  if (targetRole === 'OWNER' && newRole !== 'OWNER' && ownerCount <= 1) {
    throw new BadRequestException('A workspace needs at least one Owner. Make someone else an Owner first');
  }
}

export function assertCanRemove(input: { actorRole: WorkspaceRole; targetRole: WorkspaceRole; ownerCount: number }) {
  const { actorRole, targetRole, ownerCount } = input;
  if (actorRole === 'MEMBER') throw new ForbiddenException('Only Owners and Admins can remove members');
  if (targetRole === 'OWNER' && actorRole !== 'OWNER') {
    throw new ForbiddenException('Admins cannot remove an Owner');
  }
  if (targetRole === 'OWNER' && ownerCount <= 1) {
    throw new BadRequestException('The last Owner cannot be removed');
  }
}

/** "Harbor Studio!" → "harbor-studio". Akhiran acak ditambahkan oleh pemanggil agar unik. */
export function slugify(name: string) {
  return (
    name
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'workspace'
  );
}
