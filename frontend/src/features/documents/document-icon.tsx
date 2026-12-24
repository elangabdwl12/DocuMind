import { cn } from '@/lib/utils';

/** Selembar halaman dengan sudut terlipat. */
export function DocumentIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 30 36" className={cn('h-9 w-[30px] shrink-0', className)} aria-hidden="true">
      <path
        d="M3 1h17l9 9v22a3 3 0 0 1-3 3H3a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2z"
        className="fill-primary-soft stroke-primary/45"
      />
      <path d="M7 16h15M7 21h15M7 26h9" className="stroke-primary" strokeWidth="2" />
    </svg>
  );
}
