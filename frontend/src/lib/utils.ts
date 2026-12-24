import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Gabungkan class Tailwind dengan aman.
 * Contoh: cn('px-2', isActive && 'bg-primary', 'px-4') → 'bg-primary px-4'
 * (twMerge membuang class yang bertabrakan, clsx membuang nilai false/undefined)
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Ambil inisial nama untuk avatar: "Andi Pratama" → "AP" */
export function initials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
}
