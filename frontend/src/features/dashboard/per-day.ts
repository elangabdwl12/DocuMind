import type { Doc, Insights } from '@/lib/types';

export const DAYS = 14;

export interface Day {
  /** Tanggal kalender YYYY-MM-DD di zona waktu perangkat. */
  date: string;
  value: number;
  /** Rincian untuk keterangan saat batangnya disorot. */
  detail: number;
}

const localDate = (d: Date) =>
  [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');

/** 14 hari terakhir. Hari kosong tetap ikut, agar jeda di grafik terlihat. */
const lastDays = (now: Date): Day[] =>
  Array.from({ length: DAYS }, (_, i) => ({
    date: localDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (DAYS - 1 - i))),
    value: 0,
    detail: 0,
  }));

/** Jumlah halaman (value) dan dokumen (detail) yang ditambahkan tiap hari. */
export function pagesPerDay(docs: Doc[], now = new Date()) {
  const days = lastDays(now);
  for (const doc of docs) {
    const day = days.find((d) => d.date === localDate(new Date(doc.createdAt)));
    if (!day) continue;
    day.value += doc.pageCount ?? 0;
    day.detail += 1;
  }
  return days;
}

/** Jumlah pertanyaan (value) dan jawaban yang bersumber (detail) tiap hari. */
export const questionsPerDay = (rows: Insights['days'], now = new Date()) =>
  lastDays(now).map((day) => {
    const row = rows.find((r) => r.date === day.date);
    return row ? { ...day, value: row.questions, detail: row.sourced } : day;
  });
