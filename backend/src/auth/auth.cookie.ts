import type { CookieOptions } from 'express';

export const AUTH_COOKIE = 'documind_token';

/**
 * Token login disimpan di cookie httpOnly:
 * - httpOnly: tidak bisa dibaca JavaScript, jadi tidak bisa dicuri lewat XSS.
 * - sameSite 'lax': tidak ikut terkirim pada POST/PATCH/DELETE dari situs lain (mencegah CSRF).
 * - secure: di production hanya dikirim lewat HTTPS.
 */
export function authCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 24 * 60 * 60 * 1000, // sama dengan JWT_EXPIRES_IN default (1 hari)
  };
}
