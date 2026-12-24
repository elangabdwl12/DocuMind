import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

const DAYS = 14;
const TOP = 5;

/**
 * Angka tanya jawab satu workspace untuk dashboard. Hanya jumlahnya: teks pertanyaan bersifat pribadi,
 * jadi tidak pernah ikut dikirim ke anggota lain.
 */
@Injectable()
export class InsightsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Harinya mengikuti zona waktu pengguna. Hari tanpa pertanyaan tidak ikut. */
  async forWorkspace(workspaceId: string, timeZone: string) {
    const [days, cited] = await Promise.all([
      this.prisma.$queryRaw<{ date: string; questions: number; sourced: number }[]>`
        SELECT to_char(q."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${timeZone}, 'YYYY-MM-DD') AS date,
               count(*)::int AS questions,
               count(*) FILTER (WHERE EXISTS (SELECT 1 FROM "Citation" c WHERE c."questionId" = q.id))::int AS sourced
        FROM "Question" q
        WHERE q."workspaceId" = ${workspaceId}
          AND (q."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${timeZone})::date
              > (now() AT TIME ZONE ${timeZone})::date - ${DAYS}::int
        GROUP BY 1 ORDER BY 1`,
      // Satu jawaban yang mengutip tiga potongan dari dokumen yang sama tetap dihitung sekali.
      this.prisma.$queryRaw<{ id: string; name: string; answers: number }[]>`
        SELECT d.id, d.name, count(DISTINCT q.id)::int AS answers
        FROM "Question" q
        JOIN "Citation" c ON c."questionId" = q.id
        JOIN "Chunk" k ON k.id = c."chunkId"
        JOIN "Document" d ON d.id = k."documentId"
        WHERE q."workspaceId" = ${workspaceId}
          AND (q."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${timeZone})::date
              > (now() AT TIME ZONE ${timeZone})::date - ${DAYS}::int
        GROUP BY d.id ORDER BY answers DESC, d.name LIMIT ${TOP}`,
    ]);
    return { days, cited };
  }
}
