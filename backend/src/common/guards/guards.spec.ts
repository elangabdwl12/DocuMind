import { ForbiddenException, HttpException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import type { JwtService } from '@nestjs/jwt';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { AuthGuard } from './auth.guard.js';
import { RateLimitGuard } from './rate-limit.guard.js';
import { RolesGuard } from './roles.guard.js';
import { WorkspaceGuard } from './workspace.guard.js';

function context(request: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => () => undefined,
    getClass: () => class {},
  } as unknown as ExecutionContext;
}

const reflector = (value: unknown) => ({ getAllAndOverride: () => value, get: () => value }) as unknown as Reflector;

describe('AuthGuard', () => {
  const user = { id: 'u1', email: 'a@b.c', name: 'A', isActive: true, passwordChangedAt: null as Date | null };

  function guard(payload: { sub: string; iat: number }, dbUser: typeof user | null, isPublic = false) {
    const jwt = { verifyAsync: vi.fn().mockResolvedValue(payload) } as unknown as JwtService;
    const prisma = { user: { findUnique: vi.fn().mockResolvedValue(dbUser) } } as unknown as PrismaService;
    return new AuthGuard(jwt, reflector(isPublic), prisma);
  }

  it('menolak request tanpa token', async () => {
    await expect(guard({ sub: 'u1', iat: 0 }, user).canActivate(context({ headers: {} }))).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('menerima token sah dari cookie dan mengisi request.user', async () => {
    const req: Record<string, unknown> = { headers: {}, cookies: { documind_token: 't' } };
    await expect(guard({ sub: 'u1', iat: 1000 }, user).canActivate(context(req))).resolves.toBe(true);
    expect(req.user).toEqual({ id: 'u1', email: 'a@b.c', name: 'A' });
  });

  it('menolak token yang dibuat sebelum password diganti', async () => {
    const changed = { ...user, passwordChangedAt: new Date(2_000_000) };
    const req = { headers: {}, cookies: { documind_token: 't' } };
    await expect(guard({ sub: 'u1', iat: 1_000 }, changed).canActivate(context(req))).rejects.toThrow(
      'Your password was changed. Please sign in again',
    );
  });

  it('menerima token yang dibuat setelah password diganti', async () => {
    const changed = { ...user, passwordChangedAt: new Date(2_000_000) };
    const req = { headers: {}, cookies: { documind_token: 't' } };
    await expect(guard({ sub: 'u1', iat: 2_000 }, changed).canActivate(context(req))).resolves.toBe(true);
  });

  it('endpoint publik tetap lolos walaupun token tidak sah', async () => {
    const jwt = { verifyAsync: vi.fn().mockRejectedValue(new Error('bad')) } as unknown as JwtService;
    const g = new AuthGuard(jwt, reflector(true), {} as PrismaService);
    const req: Record<string, unknown> = { headers: {}, cookies: { documind_token: 'rusak' } };
    await expect(g.canActivate(context(req))).resolves.toBe(true);
    expect(req.user).toBeUndefined();
  });
});

describe('WorkspaceGuard', () => {
  function guard(membership: unknown) {
    const prisma = { membership: { findUnique: vi.fn().mockResolvedValue(membership) } };
    return { prisma, guard: new WorkspaceGuard(prisma as unknown as PrismaService) };
  }

  it('melewati route tanpa :workspaceId', async () => {
    const { guard: g, prisma } = guard(null);
    await expect(g.canActivate(context({ params: {}, user: { id: 'u1' } }))).resolves.toBe(true);
    expect(prisma.membership.findUnique).not.toHaveBeenCalled();
  });

  it('mengembalikan 404 (bukan 403) untuk yang bukan anggota', async () => {
    const { guard: g } = guard(null);
    await expect(g.canActivate(context({ params: { workspaceId: 'w2' }, user: { id: 'u1' } }))).rejects.toThrow(
      NotFoundException,
    );
  });

  it('mengisi request.membership untuk anggota', async () => {
    const membership = { id: 'm1', workspaceId: 'w1', userId: 'u1', role: 'MEMBER' };
    const { guard: g } = guard(membership);
    const req: Record<string, unknown> = { params: { workspaceId: 'w1' }, user: { id: 'u1' } };
    await expect(g.canActivate(context(req))).resolves.toBe(true);
    expect(req.membership).toEqual(membership);
  });
});

describe('RolesGuard', () => {
  it('mengizinkan jika endpoint tidak memakai @Roles', () => {
    expect(new RolesGuard(reflector(undefined)).canActivate(context({}))).toBe(true);
  });

  it('menolak MEMBER di endpoint khusus Owner/Admin dengan 403', () => {
    const g = new RolesGuard(reflector(['OWNER', 'ADMIN']));
    expect(() => g.canActivate(context({ membership: { role: 'MEMBER' } }))).toThrow(ForbiddenException);
  });

  it('mengizinkan ADMIN di endpoint khusus Owner/Admin', () => {
    const g = new RolesGuard(reflector(['OWNER', 'ADMIN']));
    expect(g.canActivate(context({ membership: { role: 'ADMIN' } }))).toBe(true);
  });
});

describe('RateLimitGuard', () => {
  it('menolak request ke-6 dalam jendela 1 menit, lalu reset setelahnya', () => {
    const g = new RateLimitGuard(reflector(undefined));
    for (let i = 0; i < 5; i++) expect(g.hit('ip:login', 5, 60_000, 0)).toBe(true);
    expect(() => g.hit('ip:login', 5, 60_000, 1_000)).toThrow(HttpException);
    expect(g.hit('ip:login', 5, 60_000, 61_000)).toBe(true);
  });

  it('login dihitung per IP + email: akun lain dari IP yang sama tidak ikut terblokir', () => {
    const g = new RateLimitGuard(reflector({ limit: 2, ttl: 60_000, perAccount: { ipLimit: 4 } }));
    const login = (email: string) => context({ ip: '1.1.1.1', body: { email } });
    expect(g.canActivate(login('rina@x.test'))).toBe(true);
    expect(g.canActivate(login('RINA@x.test'))).toBe(true);
    expect(() => g.canActivate(login('rina@x.test'))).toThrow(HttpException);
    // Akun lain dari IP yang sama tetap bisa masuk...
    expect(g.canActivate(login('dimas@x.test'))).toBe(true);
    // ...sampai batas per IP (4) tercapai, yang berlaku untuk semua akun.
    expect(() => g.canActivate(login('sari@x.test'))).toThrow(HttpException);
  });
});
