import { ForbiddenException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import type { DemoVisitor } from '../demo/visitor.js';
import { PrismaService } from '../prisma/prisma.service.js';

const DAY_MS = 24 * 60 * 60_000;
/** Agar satu pengunjung tidak menghabiskan jatah semua orang. */
const PER_VISITOR = 10;
const dailyLimit = () => Number(process.env.AI_DAILY_LIMIT || 100);

/**
 * Batas pemakaian AI dalam 24 jam, untuk jawaban dan ringkasan.
 * Dicatat sebelum AI dipanggil: permintaan yang dihentikan di tengah jalan pun sudah memakai jatah.
 */
@Injectable()
export class AiBudget {
  constructor(private readonly prisma: PrismaService) {}

  async spend(workspaceId: string, visitor: DemoVisitor | null) {
    if (visitor && !visitor.aiAllowed) {
      throw new ForbiddenException('In your country this demo cannot ask the AI. The sample answers still work');
    }
    const createdAt = { gte: new Date(Date.now() - DAY_MS) };
    const visitorId = visitor?.visitorId ?? null;
    await this.prisma.$transaction(async (tx) => {
      // Kunci baris workspace: permintaan yang datang bersamaan tidak bisa sama-sama lolos.
      await tx.$queryRaw`SELECT 1 FROM "Workspace" WHERE id = ${workspaceId} FOR UPDATE`;
      if ((await tx.aiUsage.count({ where: { workspaceId, createdAt } })) >= dailyLimit()) {
        throw tooMany('This workspace has used its AI answers for today. Try again tomorrow');
      }
      if (visitorId && (await tx.aiUsage.count({ where: { workspaceId, visitorId, createdAt } })) >= PER_VISITOR) {
        throw tooMany('You have used the 10 AI answers of this demo for today. The sample answers still work');
      }
      await tx.aiUsage.deleteMany({ where: { workspaceId, createdAt: { lt: createdAt.gte } } });
      await tx.aiUsage.create({ data: { workspaceId, visitorId } });
    });
  }
}

const tooMany = (message: string) => new HttpException(message, HttpStatus.TOO_MANY_REQUESTS);
