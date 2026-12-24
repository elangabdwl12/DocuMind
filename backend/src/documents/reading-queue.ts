import { Injectable, Logger } from '@nestjs/common';
import { EmbeddingQueue } from '../ai/embedding-queue.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ReaderClient, type ReadResult } from './reader-client.js';

/** Lebih lama dari batas waktu ReaderClient, jadi pembacaan yang masih berjalan tidak pernah dianggap terputus. */
export const STALE_AFTER_MS = 3 * 60_000;
const MAX_PARALLEL = 2;

/** Belum dimulai, atau dimulai oleh server yang mati di tengah jalan. */
export const isWaiting = (startedAt: Date | null, now = Date.now()) =>
  !startedAt || startedAt.getTime() < now - STALE_AFTER_MS;

/**
 * Membaca dokumen di belakang layar, paling banyak dua sekaligus.
 * Antrean di memori boleh hilang: status READING tersimpan di database, dan daftar dokumen
 * memasukkan lagi yang tertinggal ke antrean setiap kali dibuka.
 */
@Injectable()
export class ReadingQueue {
  private readonly logger = new Logger(ReadingQueue.name);
  private readonly waiting = new Set<string>();
  private running = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly reader: ReaderClient,
    private readonly embeddings: EmbeddingQueue,
  ) {}

  add(documentId: string) {
    this.waiting.add(documentId);
    void this.next();
  }

  private async next(): Promise<void> {
    const [id] = this.waiting;
    if (!id || this.running >= MAX_PARALLEL) return;
    this.waiting.delete(id);
    this.running += 1;
    try {
      await this.read(id);
    } catch (error) {
      this.logger.error(`Gagal menyimpan hasil baca dokumen ${id}: ${String(error)}`);
    } finally {
      this.running -= 1;
      void this.next();
    }
  }

  async read(id: string) {
    // Klaim bersyarat: jika dua proses mencoba bersamaan, hanya satu yang mendapat count 1.
    const startedAt = new Date();
    const { count } = await this.prisma.document.updateMany({
      where: {
        id,
        status: 'READING',
        OR: [{ readStartedAt: null }, { readStartedAt: { lt: new Date(startedAt.getTime() - STALE_AFTER_MS) } }],
      },
      data: { readStartedAt: startedAt },
    });
    if (count === 0) return;

    const { workspaceId } = await this.prisma.document.findUniqueOrThrow({
      where: { id },
      select: { workspaceId: true },
    });
    await this.save(id, workspaceId, startedAt, await this.reader.read(workspaceId, id));
    this.embeddings.add(workspaceId);
  }

  /** Potongan, status, dan pemberitahuan ditulis bersama: semuanya tersimpan atau tidak sama sekali. */
  private async save(id: string, workspaceId: string, startedAt: Date, result: ReadResult) {
    const failed = 'error' in result;
    await this.prisma.$transaction(async (tx) => {
      // readStartedAt berbeda berarti proses lain sudah mengambil alih; 0 baris juga berarti dokumennya dihapus.
      const [doc] = await tx.document.updateManyAndReturn({
        where: { id, status: 'READING', readStartedAt: startedAt },
        data: {
          status: failed ? 'FAILED' : 'READY',
          error: failed ? result.error : null,
          pageCount: result.pageCount,
        },
        select: { uploadedById: true },
      });
      if (!doc) return;

      await tx.chunk.deleteMany({ where: { documentId: id } });
      if (!failed) {
        await tx.chunk.createMany({
          data: result.chunks.map((chunk, position) => ({ ...chunk, position, workspaceId, documentId: id })),
        });
      }
      if (doc.uploadedById) {
        await tx.notification.upsert({
          where: { userId_documentId: { userId: doc.uploadedById, documentId: id } },
          create: { workspaceId, userId: doc.uploadedById, documentId: id },
          update: { readAt: null, createdAt: new Date() },
        });
      }
    });
  }
}
