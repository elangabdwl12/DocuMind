import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { createHmac } from 'node:crypto';
import type { Request } from 'express';
import type { AuthRequest } from '../common/decorators/current-user.decorator.js';
import { isDemoMode } from '../common/guards/demo-mode.guard.js';

/** Pengunjung demo online. Banyak orang masuk dengan akun yang sama, jadi akunnya tidak cukup untuk membedakan. */
export interface DemoVisitor {
  /** Berganti tiap kali masuk. Dipakai agar pengunjung hanya melihat pertanyaannya sendiri. */
  sessionId: string;
  /** IP yang diacak satu arah. Dipakai untuk batas harian, karena masuk ulang tidak mengubahnya. */
  visitorId: string;
  /** false = AI tidak boleh dipakai dari negara ini. */
  aiAllowed: boolean;
}

/** Negara EEA, Swiss, dan Inggris. Syarat Gemini mewajibkan paket berbayar untuk pengguna di sana. */
const PAID_ONLY = new Set(
  'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO CH GB'.split(' '),
);

export function visitorOf(request: Request & AuthRequest, env = process.env): DemoVisitor {
  const country = String(request.headers['x-vercel-ip-country'] ?? '');
  return {
    sessionId: request.user?.sessionId ?? 'unknown',
    visitorId: createHmac('sha256', `${env.JWT_SECRET}:visitor`).update(String(request.ip)).digest('base64url'),
    aiAllowed: env.DEMO_GEMINI_PAID === 'true' || !PAID_ONLY.has(country),
  };
}

/** null di luar demo online. */
export const Visitor = createParamDecorator((_: unknown, ctx: ExecutionContext): DemoVisitor | null =>
  isDemoMode() ? visitorOf(ctx.switchToHttp().getRequest<Request & AuthRequest>()) : null,
);
