import { lease } from '@/test/utils';
import { DAYS, pagesPerDay, questionsPerDay } from './per-day';

describe('pagesPerDay', () => {
  it('menjumlahkan halaman per hari dan mengabaikan yang lebih tua dari 14 hari', () => {
    const now = new Date(2026, 11, 23, 13, 0);
    const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString();
    const days = pagesPerDay(
      [
        { ...lease, createdAt: at(23, 1), pageCount: 6 },
        { ...lease, createdAt: at(23, 12), pageCount: 10 },
        { ...lease, createdAt: at(10, 0), pageCount: null },
        { ...lease, createdAt: at(9, 23), pageCount: 99 },
      ],
      now,
    );
    expect(days).toHaveLength(DAYS);
    expect(days.at(-1)).toEqual({ date: '2026-12-23', value: 16, detail: 2 });
    expect(days[0]).toEqual({ date: '2026-12-10', value: 0, detail: 1 });
    expect(days.reduce((sum, d) => sum + d.value, 0)).toBe(16);
  });
});

describe('questionsPerDay', () => {
  it('mengisi hari tanpa pertanyaan dengan nol', () => {
    const days = questionsPerDay([{ date: '2026-12-22', questions: 3, sourced: 2 }], new Date(2026, 11, 23, 13, 0));
    expect(days).toHaveLength(DAYS);
    expect(days.at(-2)).toEqual({ date: '2026-12-22', value: 3, detail: 2 });
    expect(days.at(-1)).toEqual({ date: '2026-12-23', value: 0, detail: 0 });
  });
});
