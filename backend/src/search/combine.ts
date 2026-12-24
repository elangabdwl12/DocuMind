export type Match = 'words' | 'meaning' | 'both';

/**
 * Reciprocal Rank Fusion: skor kata dan skor makna memakai satuan berbeda, jadi yang digabung adalah peringkatnya.
 * Potongan di urutan atas kedua daftar menang. 60 adalah nilai lazim agar peringkat pertama tidak terlalu dominan.
 */
export function fuse(lists: string[][]): string[] {
  const scores = new Map<string, number>();
  for (const list of lists) {
    list.forEach((id, rank) => scores.set(id, (scores.get(id) ?? 0) + 1 / (60 + rank)));
  }
  return [...scores].sort(([, a], [, b]) => b - a).map(([id]) => id);
}

/** Gabungan pencarian kata dan makna, beserta cara tiap potongan ditemukan. */
export const combine = (words: string[], meaning: string[], limit: number): { id: string; match: Match }[] =>
  fuse([words, meaning])
    .slice(0, limit)
    .map((id) => ({ id, match: !meaning.includes(id) ? 'words' : words.includes(id) ? 'both' : 'meaning' }));

/**
 * "Berapa pendapatannya, dan kapan harus dibayar?" berisi dua hal yang bisa ada di dokumen berbeda. Dicari sebagai
 * satu kalimat, yang satu menutupi yang lain. Kosong jika pertanyaannya hanya satu hal.
 */
export function toParts(question: string) {
  const parts = question
    .split(/[?;,]\s+(?:and\s+|dan\s+)?|\s+(?:and|dan|serta)\s+/i)
    .filter((p) => toWords(p).length > 2);
  return parts.length > 1 ? parts.slice(0, 3) : [];
}

/** Kata yang dicari, tanpa pengulangan. Tanda baca di pinggir dibuang, tetapi "18.000" tetap utuh. */
export function toWords(query: string) {
  const words = query.toLowerCase().match(/[\p{L}\p{N}](?:\S*[\p{L}\p{N}%])?/gu) ?? [];
  return [...new Set(words)].filter((w) => w.length > 1).slice(0, 12);
}
