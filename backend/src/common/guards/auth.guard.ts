import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator.js';
import type { AuthRequest } from '../decorators/current-user.decorator.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AUTH_COOKIE } from '../../auth/auth.cookie.js';

/**
 * Guard global: semua endpoint wajib login kecuali yang diberi @Public().
 * 1. Ambil token dari cookie httpOnly (atau header Authorization: Bearer untuk alat seperti Postman).
 * 2. Verifikasi tanda tangan dan masa berlaku JWT.
 * 3. Cek user di database: masih aktif, dan token dibuat SETELAH password terakhir diganti.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const request = context.switchToHttp().getRequest<Request & AuthRequest>();
    const token = this.extractToken(request);

    if (isPublic) {
      // Endpoint publik tetap mengenali user yang login (misal pratinjau undangan), tanpa mewajibkan.
      if (token) request.user = await this.resolveUser(token).catch(() => undefined);
      return true;
    }

    if (!token) throw new UnauthorizedException('Please sign in first');
    request.user = await this.resolveUser(token);
    return true;
  }

  private async resolveUser(token: string) {
    let payload: { sub: string; iat: number; sid?: string };
    try {
      payload = await this.jwt.verifyAsync(token);
    } catch {
      throw new UnauthorizedException('Your session is invalid or has expired');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, name: true, isActive: true, passwordChangedAt: true },
    });
    if (!user || !user.isActive) throw new UnauthorizedException('This account is not active');
    if (user.passwordChangedAt && payload.iat * 1000 < user.passwordChangedAt.getTime()) {
      throw new UnauthorizedException('Your password was changed. Please sign in again');
    }
    return { id: user.id, email: user.email, name: user.name, sessionId: payload.sid };
  }

  private extractToken(request: Request): string | undefined {
    const fromCookie = (request.cookies as Record<string, string> | undefined)?.[AUTH_COOKIE];
    if (fromCookie) return fromCookie;
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    return type === 'Bearer' ? token : undefined;
  }
}
