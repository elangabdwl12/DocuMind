import { Transform } from 'class-transformer';

/** Buang spasi di awal dan akhir sebelum teks divalidasi. */
export const Trim = () =>
  Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value));
