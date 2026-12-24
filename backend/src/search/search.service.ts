import { Injectable } from '@nestjs/common';
import { AiConnectionService } from '../ai/ai-connection.service.js';
import { AiError, asQuery, Gemini } from '../ai/gemini.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { combine, fuse, toParts, toWords } from './combine.js';
import type { SearchDto } from './dto/search.dto.js';

/** Calon dari tiap cara mencari, sebelum digabung. */
const CANDIDATES = 30;
const RESULTS = 10;
/**
 * Pencarian makna selalu menemukan "yang paling dekat". Di bawah angka ini, isinya sudah tidak berhubungan.
 * Diukur dengan Gemini asli pada dokumen demo: 12 pertanyaan yang ada jawabannya mendapat 0.68 ke atas,
 * 6 yang tidak ada jawabannya paling tinggi 0.64. Ukur ulang kalau model embedding diganti.
 */
const MIN_SIMILARITY = 0.65;
const QUERY_TIMEOUT_MS = 8_000;
/** Bahan untuk menjawab satu pertanyaan. */
const PASSAGES = 12;
/** Dari pertanyaan gabungan, tiap bagiannya pasti mendapat tempat sebanyak ini. */
const PER_PART = 3;
/** Dokumen sependek ini dikirim utuh: lebih teliti daripada memilih potongannya. */
const WHOLE_DOCUMENT = 60;

const passageSelect = {
  id: true,
  page: true,
  text: true,
  document: { select: { id: true, name: true } },
} as const satisfies Prisma.ChunkSelect;
export type Passage = Prisma.ChunkGetPayload<{ select: typeof passageSelect }>;

@Injectable()
export class SearchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly connections: AiConnectionService,
    private readonly gemini: Gemini,
  ) {}

  /** Jika Gemini bermasalah, hasil kata tetap diberikan dan masalahnya dijelaskan di notice. */
  async search(workspaceId: string, { q, mode }: SearchDto) {
    const words = toWords(q);
    const [byWords, { ids: byMeaning, notice }] = await Promise.all([
      this.byWords(workspaceId, words),
      mode === 'words' ? { ids: [], notice: null } : this.byMeaning(workspaceId, q),
    ]);
    const found = combine(byWords, byMeaning, RESULTS);
    const chunks = await this.prisma.chunk.findMany({
      where: { workspaceId, id: { in: found.map((f) => f.id) } },
      select: passageSelect,
    });
    const results = found.flatMap(({ id, match }) => {
      const chunk = chunks.find((c) => c.id === id);
      return chunk ? [{ ...chunk, match }] : [];
    });
    return { words, results, notice };
  }

  /** Potongan yang paling mungkin memuat jawaban, ditambah yang wajib ikut (sumber jawaban sebelumnya). */
  async passagesFor(workspaceId: string, key: string, question: string, documentId: string | null, always: string[]) {
    const scope = { workspaceId, ...(documentId && { documentId }) };
    const whole = !!documentId && (await this.prisma.chunk.count({ where: scope })) <= WHOLE_DOCUMENT;
    let ids: string[] = [];
    if (!whole) {
      // Nomor polis atau tanggal lebih tepat dicari sebagai kata daripada lewat maknanya.
      const codes = toWords(question).filter((w) => /\d/.test(w));
      const [byMeaning, byCode] = await Promise.all([
        this.closest(workspaceId, key, [question, ...toParts(question)], documentId),
        this.byWords(workspaceId, codes),
      ]);
      const lists = byMeaning.map((rows) => rows.map((r) => r.id));
      const perPart = lists.slice(1).flatMap((list) => list.slice(0, PER_PART));
      ids = [...new Set([...perPart, ...fuse([byCode, ...lists])])].slice(0, PASSAGES).concat(always);
    }
    // Kontrak sering hanya menulis "the Client". Siapa orangnya ada di pembuka, jadi pembuka tiap dokumen ikut dikirim.
    const chosen = { OR: [{ id: { in: ids } }, { position: 0, document: { chunks: { some: { id: { in: ids } } } } }] };
    return this.prisma.chunk.findMany({
      where: { ...scope, ...(!whole && chosen) },
      orderBy: [{ documentId: 'asc' }, { position: 'asc' }],
      select: passageSelect,
    });
  }

  /**
   * Potongan yang memuat semua kata. Dicari sebagai bagian kata, karena imbuhan bahasa Indonesia ada di depan:
   * "batal" harus menemukan "dibatalkan". Potongan yang memuatnya di awal kata didahulukan.
   */
  private async byWords(workspaceId: string, words: string[]) {
    if (!words.length) return [];
    const contains = words.map((w) => Prisma.sql`text ILIKE ${`%${w.replace(/[\\%_]/g, '\\$&')}%`}`);
    const starts = words.map((w) => `\\m${w.replace(/[^\p{L}\p{N}]/gu, '\\$&')}`);
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Chunk" WHERE "workspaceId" = ${workspaceId} AND ${Prisma.join(contains, ' AND ')}
      ORDER BY (SELECT count(*) FROM unnest(${starts}::text[]) AS start WHERE text ~* start) DESC,
               word_similarity(${words.join(' ')}, text) DESC, id
      LIMIT ${CANDIDATES}`;
    return rows.map((r) => r.id);
  }

  private async byMeaning(workspaceId: string, q: string) {
    try {
      const key = await this.connections.openKey(workspaceId);
      if (!key) return { ids: [], notice: null };
      const [rows] = await this.closest(workspaceId, key, [q], null);
      return { ids: rows.filter((r) => r.similarity >= MIN_SIMILARITY).map((r) => r.id), notice: null };
    } catch (error) {
      if (error instanceof AiError) return { ids: [], notice: error.message };
      throw error;
    }
  }

  /**
   * Potongan terdekat untuk tiap teks. Semua teks diubah menjadi vektor dalam satu panggilan ke Gemini.
   * Tanpa indeks vektor (HNSW), dan itu disengaja: indeks itu mencari di semua workspace dulu, baru menyaring,
   * sehingga hasil workspace kecil bisa hilang. Satu workspace cukup kecil untuk dibandingkan satu per satu.
   */
  private async closest(workspaceId: string, key: string, texts: string[], documentId: string | null) {
    const vectors = await this.gemini.embed(key, texts.map(asQuery), QUERY_TIMEOUT_MS);
    return Promise.all(
      vectors.map(
        (vector) => this.prisma.$queryRaw<{ id: string; similarity: number }[]>`
      SELECT id, 1 - (embedding <=> ${JSON.stringify(vector)}::vector) AS similarity FROM "Chunk"
      WHERE "workspaceId" = ${workspaceId} AND embedding IS NOT NULL
        AND (${documentId}::text IS NULL OR "documentId" = ${documentId})
      ORDER BY similarity DESC LIMIT ${CANDIDATES}`,
      ),
    );
  }
}
