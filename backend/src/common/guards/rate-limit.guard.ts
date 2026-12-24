import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';

/**
 * Rate limit per IP dengan jendela waktu tetap.
 * Hitungan disimpan di memori proses: cukup untuk satu instance server.
 * Jika backend dijalankan lebih dari satu instance, pindahkan hitungan ke Redis.
 */
export interface RateLimitOptions {
  limit: number;
  ttl: number; // milidetik
  /**
   * Hitung per IP + email (dari body), bukan hanya per IP. Dipakai untuk login:
   * satu akun tetap dibatasi ketat, tetapi beberapa orang di balik satu IP kantor tidak saling memblokir.
   * Sebagai pengaman tebak-massal ke banyak akun, satu IP tetap dibatasi ipLimit per jendela.
   */
  perAccount?: { ipLimit: number };
}

export const RATE_LIMIT_KEY = 'rateLimit';
// Satu halaman SPA memuat beberapa query sekaligus (workspace, folder, dokumen, ...), dan pengguna di
// balik satu IP kantor berbagi batas ini, jadi batas umum dibuat longgar; endpoint sensitif punya batas sendiri.
export const DEFAULT_RATE_LIMIT: RateLimitOptions = { limit: 300, ttl: 60_000 };

/** Batas khusus untuk satu endpoint, contoh: @RateLimit({ limit: 5, ttl: 60_000 }) */
export const RateLimit = (options: RateLimitOptions) => SetMetadata(RATE_LIMIT_KEY, options);

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const custom = this.reflector.get<RateLimitOptions | undefined>(RATE_LIMIT_KEY, context.getHandler());
    const { limit, ttl } = custom ?? DEFAULT_RATE_LIMIT;
    const request = context.switchToHttp().getRequest<Request>();
    // Endpoint dengan batas khusus dihitung terpisah dari batas umum.
    const scope = custom ? `${context.getClass().name}.${context.getHandler().name}` : 'global';
    if (custom?.perAccount) {
      const body = request.body as { email?: unknown } | undefined;
      const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
      this.hit(`${request.ip}:${scope}`, custom.perAccount.ipLimit, ttl);
      return this.hit(`${request.ip}:${scope}:${email}`, limit, ttl);
    }
    return this.hit(`${request.ip}:${scope}`, limit, ttl);
  }

  /** Catat satu request; lempar 429 jika batas terlampaui. */
  hit(key: string, limit: number, ttl: number, now = Date.now()): boolean {
    const entry = this.hits.get(key);
    if (!entry || entry.resetAt <= now) {
      this.hits.set(key, { count: 1, resetAt: now + ttl });
      this.cleanup(now);
      return true;
    }
    entry.count += 1;
    if (entry.count > limit) {
      throw new HttpException('Too many attempts. Try again in 1 minute', HttpStatus.TOO_MANY_REQUESTS);
    }
    return true;
  }

  private cleanup(now: number) {
    if (this.hits.size < 10_000) return;
    for (const [key, entry] of this.hits) if (entry.resetAt <= now) this.hits.delete(key);
  }
}
