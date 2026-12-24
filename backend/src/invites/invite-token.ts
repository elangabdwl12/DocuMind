import { createHash, randomBytes } from 'node:crypto';

/** Masa berlaku tautan undangan. */
export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Token acak 32 byte (256 bit), aman dipakai di URL. */
export function generateInviteToken() {
  return randomBytes(32).toString('base64url');
}

/**
 * SHA-256 cukup (tidak perlu bcrypt) karena token berentropi tinggi dan acak:
 * tidak bisa ditebak dengan kamus seperti password. Hash deterministik juga memungkinkan
 * pencarian langsung lewat index unik tokenHash.
 */
export function hashInviteToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export type InviteState = 'active' | 'expired' | 'revoked';

export function inviteState(invite: { expiresAt: Date; revokedAt: Date | null }, now = new Date()): InviteState {
  if (invite.revokedAt) return 'revoked';
  if (invite.expiresAt.getTime() <= now.getTime()) return 'expired';
  return 'active';
}
