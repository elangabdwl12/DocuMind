import { cn } from '@/lib/utils';

/** Logo DocuMind: selembar dokumen dengan satu baris yang disorot. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-9', className)} aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#7a2e7e" />
      <path d="M10 7h8l5 5v13H10z" fill="#fff" />
      <path d="M12.5 17.5h8" stroke="#ffd52e" strokeWidth="3.6" />
    </svg>
  );
}

export function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark />
      <span className="text-lg font-extrabold tracking-tight">DocuMind</span>
    </div>
  );
}
