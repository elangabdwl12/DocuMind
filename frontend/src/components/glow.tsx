import { cn } from '@/lib/utils';

/**
 * Cahaya radial gradient di latar kartu: warna memudar dari satu titik ke segala arah.
 * Dua cahaya bergerak pelan berlawanan arah sehingga warnanya terus berbaur.
 * Titik tengahnya diatur dengan left/top, jadi letaknya sama di panel lebar maupun tinggi.
 * Induknya harus "relative overflow-hidden", dan isinya "relative" agar tampil di atas cahaya.
 *
 * - vivid : untuk panel plum (kuning keemasan di kanan atas, merah muda di kiri bawah)
 * - bright: untuk kartu yang boleh menonjol; lebih terang, tetapi teks tetap memakai warna biasa
 * - soft  : untuk kartu biasa, samar agar teks tetap mudah dibaca
 */
export function Glow({ tone = 'soft' }: { tone?: 'vivid' | 'bright' | 'soft' }) {
  const vivid = tone === 'vivid';
  const strength = tone === 'bright' ? '[--gold:44%] [--accent-mix:28%]' : '[--gold:28%] [--accent-mix:16%]';
  return (
    <span aria-hidden="true" className={cn('pointer-events-none absolute inset-0 overflow-hidden', strength)}>
      <span
        className={cn(
          'absolute aspect-square -translate-1/2 animate-[glow-drift_9s_ease-in-out_infinite_alternate] rounded-full',
          vivid
            ? 'left-[92%] top-0 w-[64%] min-w-80 bg-[radial-gradient(closest-side,rgb(255_205_50/0.92),rgb(255_170_60/0.35)_50%,transparent)]'
            : 'left-full top-0 w-full bg-[radial-gradient(closest-side,color-mix(in_srgb,#ffc832_var(--gold),transparent),transparent)]',
        )}
      />
      <span
        className={cn(
          'absolute aspect-square -translate-1/2 animate-[glow-drift_12s_ease-in-out_infinite_alternate-reverse] rounded-full',
          vivid
            ? 'left-[38%] top-[108%] w-[60%] min-w-80 bg-[radial-gradient(closest-side,rgb(240_70_140/0.75),rgb(240_70_140/0.25)_55%,transparent)]'
            : 'left-0 top-full w-full bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--accent)_var(--accent-mix),transparent),transparent)]',
        )}
      />
    </span>
  );
}
