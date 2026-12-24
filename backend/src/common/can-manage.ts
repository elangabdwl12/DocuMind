import type { WorkspaceRole } from '../generated/prisma/enums.js';

/**
 * Siapa yang boleh mengubah atau menghapus dokumen dan folder:
 * Owner dan Admin untuk semuanya, Member hanya untuk miliknya sendiri.
 * Membaca boleh untuk semua anggota workspace.
 */
export function canManage(actor: { userId: string; role: WorkspaceRole }, ownerId: string | null) {
  return actor.role !== 'MEMBER' || ownerId === actor.userId;
}
