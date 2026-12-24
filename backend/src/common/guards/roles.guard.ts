import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { WorkspaceRole } from '../../generated/prisma/client.js';
import type { AuthRequest } from '../decorators/current-user.decorator.js';
import { ROLES_KEY } from '../decorators/roles.decorator.js';

/**
 * Berjalan setelah WorkspaceGuard. Jika endpoint diberi @Roles(...), peran user
 * di workspace tersebut harus termasuk di dalamnya. Anggota yang tidak berhak → 403
 * (keberadaan workspace memang sudah diketahui anggotanya).
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<WorkspaceRole[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;

    const { membership } = context.switchToHttp().getRequest<AuthRequest>();
    if (!membership || !required.includes(membership.role)) {
      throw new ForbiddenException('Your role in this workspace does not allow this action');
    }
    return true;
  }
}
