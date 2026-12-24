import { languageOf } from '../ask/prompts.js';
import type { EvalCase, PageRef } from './cases.js';

const NUMBER_WORDS: Record<string, number> = Object.fromEntries(
  [
    'one two three four five six seven eight nine ten eleven twelve',
    'satu dua tiga empat lima enam tujuh delapan sembilan sepuluh sebelas',
  ].flatMap((list) => list.split(' ').map((word, i) => [word, i + 1])),
);

/** "$4,200", "4.200 dolar", dan "two weeks" harus bisa dibandingkan dengan "4200" dan "2 weeks". */
export const normalize = (text: string) =>
  text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/rp\.?\s*(?=\d)/g, 'rp ')
    .replace(/(?<=\d)[.,](?=\d{3}(?!\d))/g, '')
    .replace(/\p{L}+/gu, (word) => (word in NUMBER_WORDS ? String(NUMBER_WORDS[word]) : word))
    .replace(/(\d)\s+(%)/g, '$1$2');

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const mentions = (text: string, phrase: string) =>
  new RegExp(`(?<![\\p{L}\\p{N}])${escape(normalize(phrase))}(?![\\p{L}\\p{N}])`, 'u').test(normalize(text));

const numbersIn = (text: string) => new Set(normalize(text).match(/\d+(?:[.:,]\d+)*/g) ?? []);

const NOT_FOUND =
  /\b(do(es)? not|don't|doesn't|not|no) (\w+ ){0,3}(contain|mention|say|state|specify|specified|provide|include|information|penalty|give|list|cover|address|mentioned|stated|provided|included)|could not find|tidak (\w+ ){0,3}(memuat|berisi|menyebut\w*|mencantum\w*|ada|ditemukan|terdapat|tersedia|menjelaskan|memberikan|disebutkan|tercantum|mengandung|menyediakan)|belum (ada|disebut\w*)/i;

export interface Observed {
  answer: string;
  /** Halaman potongan yang dikirim ke model, lalu yang dikutip model. */
  sent: PageRef[];
  cited: PageRef[];
  /** Seluruh teks yang dilihat model: potongan, pertanyaan, dan percakapan sebelumnya. */
  seen: string;
}

export interface Score {
  /** Pencarian: semua halaman yang dibutuhkan ikut dikirim. */
  found: boolean;
  /** Semua halaman yang dibutuhkan dikutip. */
  cited: boolean;
  /** Semua fakta di kunci jawaban disebut. Untuk "absent": mengaku tidak menemukannya. */
  correct: boolean;
  /** Tidak ada angka yang tidak bisa ditemukan di bahannya, dan tidak ada hal terlarang. */
  grounded: boolean;
  /** Bahasa pertanyaan, dan tanpa istilah yang tidak dikenal pengguna. */
  language: boolean;
  /** Yang kurang, untuk dibaca manusia. */
  notes: string[];
}

export function score(c: EvalCase, { answer, sent, cited, seen }: Observed): Score {
  const text = answer.replace(/\[\d+\]/g, '');
  const missingPages = c.pages.filter((p) => !sent.includes(p));
  const uncited = c.pages.filter((p) => !cited.includes(p));
  const missingFacts = c.facts.filter((any) => !any.some((phrase) => mentions(text, phrase)));
  const admits = c.kind !== 'absent' || NOT_FOUND.test(text);
  const forbidden = (c.never ?? []).filter((phrase) => mentions(text, phrase));
  // Angka hasil hitungan yang benar ada di kunci jawaban, bukan di dokumen.
  const known = numbersIn([seen, ...c.facts.flat(), ...(c.derived ?? [])].join(' '));
  // Nomor urut daftar bukan bagian dari isi.
  const unknown = [...numbersIn(text.replace(/^\s*\d+[.)]\s/gm, ''))].filter((n) => !known.has(n));
  const lang = languageOf(text);
  // Istilah dalam DocuMind sendiri: pengguna tidak pernah melihat "passages".
  const jargon = /\bpassages?\b/i.exec(text)?.[0];
  const language = (lang === null || lang === c.lang) && !jargon;
  return {
    found: !missingPages.length,
    cited: !uncited.length,
    correct: !missingFacts.length && admits,
    grounded: !unknown.length && !forbidden.length,
    language,
    notes: [
      ...missingPages.map((p) => `tidak ikut dikirim: ${p}`),
      ...uncited.map((p) => `tidak dikutip: ${p}`),
      ...missingFacts.map((any) => `tidak disebut: ${any[0]}`),
      ...(admits ? [] : ['tidak mengaku bahwa isinya tidak ada']),
      ...unknown.map((n) => `angka tanpa asal: ${n}`),
      ...forbidden.map((phrase) => `seharusnya tidak ada: ${phrase}`),
      ...(lang === null || lang === c.lang ? [] : [`bahasanya ${lang}, seharusnya ${c.lang}`]),
      ...(jargon ? [`memakai istilah dalam: ${jargon}`] : []),
    ],
  };
}

export const CHECKS = ['found', 'cited', 'correct', 'grounded', 'language'] as const;
export const passed = (s: Score) => CHECKS.every((check) => s[check]);
