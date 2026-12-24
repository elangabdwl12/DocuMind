import { setTimeout as sleep } from 'node:timers/promises';
import { Injectable, Logger } from '@nestjs/common';
import { waitUntil } from '@vercel/functions';
import { PrismaService } from '../prisma/prisma.service.js';
import { AiConnectionService } from './ai-connection.service.js';
import { AiError, asDocument, Gemini } from './gemini.js';

const BATCH = 50;
/** Batas gratis Gemini dihitung per menit, jadi menunggu semenit biasanya cukup. */
const RETRY_AFTER_MS = 60_000;
const MAX_RETRIES = 3;
/** Setelah gagal, jangan mencoba lagi setiap kali halaman dibuka. */
const COOLDOWN_MS = 10 * 60_000;

/**
 * Menghitung vektor untuk potongan teks yang belum punya, satu putaran per workspace.
 * Yang belum selesai terlihat dari kolom embedding yang kosong, jadi pekerjaan ini aman terputus kapan saja.
 */
@Injectable()
export class EmbeddingQueue {
  private readonly logger = new Logger(EmbeddingQueue.name);
  private readonly running = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly connections: AiConnectionService,
    private readonly gemini: Gemini,
  ) {}

  add(workspaceId: string) {
    if (this.running.has(workspaceId)) return;
    this.running.add(workspaceId);
    const work = this.run(workspaceId)
      .catch((error) => this.logger.error(`Gagal menyiapkan pencarian makna: ${String(error)}`))
      .finally(() => this.running.delete(workspaceId));
    // Fungsi Vercel dibekukan setelah menjawab, kecuali diminta menunggu. Di server biasa ini tidak berpengaruh.
    waitUntil(work);
  }

  /** Lanjutkan yang tertinggal, kecuali baru saja gagal. */
  async resume(workspaceId: string) {
    const ready = await this.prisma.aiConnection.count({
      where: { workspaceId, OR: [{ errorAt: null }, { errorAt: { lt: new Date(Date.now() - COOLDOWN_MS) } }] },
    });
    if (ready) this.add(workspaceId);
  }

  async run(workspaceId: string) {
    for (let retries = 0; ;) {
      try {
        const key = await this.connections.openKey(workspaceId);
        if (!key) return;
        const chunks = await this.prisma.$queryRaw<{ id: string; text: string; name: string }[]>`
          SELECT c.id, c.text, d.name FROM "Chunk" c JOIN "Document" d ON d.id = c."documentId"
          WHERE c."workspaceId" = ${workspaceId} AND c.embedding IS NULL
          ORDER BY d."createdAt" DESC, c.position LIMIT ${BATCH}`;
        if (!chunks.length) return await this.report(workspaceId, null);

        const vectors = await this.gemini.embed(
          key,
          chunks.map((c) => asDocument(c.name, c.text)),
        );
        await this.prisma.$executeRaw`
          UPDATE "Chunk" c SET embedding = v.embedding::vector
          FROM unnest(${chunks.map((c) => c.id)}::text[], ${vectors.map((v) => JSON.stringify(v))}::text[]) AS v(id, embedding)
          WHERE c.id = v.id`;
        retries = 0;
      } catch (error) {
        if (!(error instanceof AiError)) throw error;
        if (!error.temporary || retries >= MAX_RETRIES) return await this.report(workspaceId, error.message);
        retries += 1;
        await sleep(RETRY_AFTER_MS, undefined, { ref: false });
      }
    }
  }

  private async report(workspaceId: string, error: string | null) {
    // updateMany: tidak gagal jika koneksinya baru saja diputus.
    await this.prisma.aiConnection.updateMany({
      where: { workspaceId },
      data: { error, errorAt: error ? new Date() : null },
    });
  }
}
