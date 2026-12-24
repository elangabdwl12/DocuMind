import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { WorkspaceRole } from '../../generated/prisma/client.js';

/** User yang sedang login, diisi oleh AuthGuard. */
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  sessionId?: string;
}

/** Keanggotaan user di workspace pada URL, diisi oleh WorkspaceGuard. */
export interface CurrentMembership {
  id: string;
  workspaceId: string;
  userId: string;
  role: WorkspaceRole;
}

export interface AuthRequest {
  user?: AuthUser;
  membership?: CurrentMembership;
}

/** Pemakaian: `me(@CurrentUser() user: AuthUser)` */
export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthUser => {
  return ctx.switchToHttp().getRequest<AuthRequest>().user!;
});

/** Pemakaian di route /workspaces/:workspaceId/*: `@Membership() membership: CurrentMembership` */
export const Membership = createParamDecorator((_data: unknown, ctx: ExecutionContext): CurrentMembership => {
  return ctx.switchToHttp().getRequest<AuthRequest>().membership!;
});
