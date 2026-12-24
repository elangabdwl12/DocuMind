import { useSyncExternalStore } from 'react';
import { ID } from './i18n-id';

/**
 * Dua bahasa tanpa library tambahan. Teks Inggris di kode sekaligus menjadi kunci kamus:
 *   t('New folder')                → "New folder" atau "Folder baru"
 *   t('Remove {name}', { name })   → bagian {name} diisi dari argumen kedua
 *
 * Kunci yang belum ada di kamus Indonesia (i18n-id.ts) langsung menjadi error TypeScript,
 * jadi teks baru tidak bisa lupa diterjemahkan.
 */
export type Lang = 'en' | 'id';
export type TextKey = keyof typeof ID;

export const LANGUAGES: { value: Lang; label: string }[] = [
  { value: 'id', label: 'Bahasa Indonesia' },
  { value: 'en', label: 'English' },
];

const STORAGE_KEY = 'documind-lang';

/** Pilihan tersimpan, atau bahasa browser pada kunjungan pertama. */
function initialLang(): Lang {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved === 'en' || saved === 'id') return saved;
  return navigator.language.toLowerCase().startsWith('id') ? 'id' : 'en';
}

let lang = initialLang();
document.documentElement.lang = lang;
const listeners = new Set<() => void>();

export const getLang = () => lang;

export function setLang(next: Lang) {
  lang = next;
  localStorage.setItem(STORAGE_KEY, next);
  document.documentElement.lang = next; // pembaca layar memakai pengucapan yang benar
  listeners.forEach((notify) => notify());
}

/**
 * Bahasa aktif. App memakainya, sehingga seluruh halaman dirender ulang saat bahasa diganti
 * tanpa kehilangan isi form. Komponen di dalam memo memanggilnya sendiri.
 */
export function useLang() {
  return useSyncExternalStore((notify) => {
    listeners.add(notify);
    return () => listeners.delete(notify);
  }, getLang);
}

/** Terjemahkan teks tetap di kode. Tidak bisa dipakai untuk konstanta di luar fungsi: bahasanya bisa berganti. */
export const t = (key: TextKey, params?: Record<string, string | number>) => translate(key, params);

/** Terjemahkan teks dari luar (pesan server, pesan Zod). Teks yang tidak dikenal tampil apa adanya. */
export const translate = (text: string, params: Record<string, string | number> = {}) => {
  let translated = text;
  if (lang === 'id') {
    // Pesan server bisa berisi angka, misalnya "This workspace already has 100 folders...". Kuncinya memakai {n}.
    const [n = ''] = /\d+/.exec(text) ?? [];
    const key = Object.hasOwn(ID, text) ? text : text.replace(n, '{n}');
    if (Object.hasOwn(ID, key)) {
      translated = ID[key as TextKey];
      if (key !== text) params = { ...params, n };
    }
  }
  return translated.replace(/\{(\w+)\}/g, (match, name: string) => String(params[name] ?? match));
};
