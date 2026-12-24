import { type TextKey } from '@/lib/i18n';
import type { WorkspaceRole } from './types';

export const ROLE_LABEL: Record<WorkspaceRole, TextKey> = { OWNER: 'Owner', ADMIN: 'Admin', MEMBER: 'Member' };

export const ROLE_DESCRIPTION: Record<WorkspaceRole, string> = {
  OWNER: 'Full access, including other Owners',
  ADMIN: 'Manages members, invites, and all documents',
  MEMBER: 'Reads every document and manages their own uploads',
};

export const canManageMembers = (role?: WorkspaceRole) => role === 'OWNER' || role === 'ADMIN';

/**
 * Cermin aturan backend untuk menyembunyikan kontrol yang pasti ditolak.
 * Backend tetap menjadi penentu akhir.
 */
export function canEditMember(myRole: WorkspaceRole | undefined, targetRole: WorkspaceRole) {
  if (myRole === 'OWNER') return true;
  return myRole === 'ADMIN' && targetRole !== 'OWNER';
}

export function assignableRoles(myRole: WorkspaceRole | undefined): WorkspaceRole[] {
  return myRole === 'OWNER' ? ['OWNER', 'ADMIN', 'MEMBER'] : ['ADMIN', 'MEMBER'];
}
