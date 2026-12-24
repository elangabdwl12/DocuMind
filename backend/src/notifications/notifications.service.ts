import { Injectable } from '@nestjs/common';
import type { CurrentMembership } from '../common/decorators/current-user.decorator.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** Pemberitahuan ditulis ReadingQueue saat dokumen selesai dibaca; di sini hanya dibaca dan ditandai. */
@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async list({ workspaceId, userId }: CurrentMembership) {
    // Dokumen yang sedang dibaca ulang disembunyikan sampai hasilnya ada.
    const where: Prisma.NotificationWhereInput = {
      workspaceId,
      userId,
      document: { status: { in: ['READY', 'FAILED'] } },
    };
    const [items, unread] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 15,
        select: {
          id: true,
          readAt: true,
          createdAt: true,
          document: { select: { id: true, name: true, status: true, error: true, pageCount: true } },
        },
      }),
      this.prisma.notification.count({ where: { ...where, readAt: null } }),
    ]);
    return { items, unread };
  }

  async markAllRead({ workspaceId, userId }: CurrentMembership) {
    await this.prisma.notification.updateMany({
      where: { workspaceId, userId, readAt: null },
      data: { readAt: new Date() },
    });
  }
}
