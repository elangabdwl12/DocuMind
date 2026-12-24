import { getLang, t } from './i18n';

/** Tanggal mengikuti bahasa yang dipilih dan zona waktu perangkat pengguna. */
const options = { day: 'numeric', month: 'short', year: 'numeric' } as const;
const dateFormat = { en: new Intl.DateTimeFormat('en-US', options), id: new Intl.DateTimeFormat('id-ID', options) };

export const formatDate = (iso: string) => dateFormat[getLang()].format(new Date(iso));

/** Tanggal kalender YYYY-MM-DD tanpa jam: "Dec 22" atau "22 Des". UTC agar harinya tidak bergeser. */
export const formatDay = (date: string, weekday = false) =>
  new Intl.DateTimeFormat(getLang() === 'id' ? 'id-ID' : 'en-US', {
    day: 'numeric',
    month: 'short',
    weekday: weekday ? 'long' : undefined,
    timeZone: 'UTC',
  }).format(new Date(date));

export function relativeTime(iso: string, now = new Date()) {
  const minutes = Math.floor(Math.max(0, now.getTime() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return t('just now');
  if (minutes < 60) return minutes === 1 ? t('1 minute ago') : t('{n} minutes ago', { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? t('1 hour ago') : t('{n} hours ago', { n: hours });
  const days = Math.floor(hours / 24);
  if (days < 7) return days === 1 ? t('1 day ago') : t('{n} days ago', { n: days });
  return formatDate(iso);
}

export const formatNumber = (n: number) => n.toLocaleString(getLang() === 'id' ? 'id-ID' : 'en-US');

export const formatPages = (n: number) => (n === 1 ? t('1 page') : t('{n} pages', { n: formatNumber(n) }));

/** Satuan desimal, seperti yang ditampilkan sistem operasi: "18 KB", "2.4 MB". */
export const formatBytes = (bytes: number) => {
  const [size, unit] = bytes < 1_000_000 ? [Math.ceil(bytes / 1000), 'KB'] : [bytes / 1_000_000, 'MB'];
  return `${new Intl.NumberFormat(getLang(), { maximumFractionDigits: 1 }).format(size)} ${unit}`;
};
