import { CanActivate, ExecutionContext, Injectable, NotFoundException } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthRequest } from '../decorators/current-user.decorator.js';
import { PrismaService } from '../../prisma/prisma.service.js';

export const WORKSPACE_NOT_FOUND = 'Workspace not found';

/**
 * Guard global untuk isolasi tenant. Berlaku pada setiap route yang punya parameter :workspaceId,
 * jadi route workspace baru otomatis terlindungi tanpa perlu diingat satu per satu.
 *
 * Bukan anggota → 404, bukan 403: jawaban 403 akan membocorkan bahwa workspace dengan ID itu ada.
 */
@Injectable()
export class WorkspaceGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request & AuthRequest>();
    const workspaceId = request.params?.workspaceId;
    if (workspaceId === undefined) return true;
    if (typeof workspaceId !== 'string' || !request.user) throw new NotFoundException(WORKSPACE_NOT_FOUND);

    const membership = await this.prisma.membership.findUnique({
      where: { workspaceId_userId: { workspaceId, userId: request.user.id } },
      select: { id: true, workspaceId: true, userId: true, role: true },
    });
    if (!membership) throw new NotFoundException(WORKSPACE_NOT_FOUND);

    request.membership = membership;
    return true;
  }
}
