/** Pecah teks menjadi bagian biasa dan bagian yang memuat kata pencarian. startOnly = hanya di awal kata. */
export function highlight(text: string, words: string[], startOnly = false): { text: string; on: boolean }[] {
  if (!words.length) return [{ text, on: false }];
  // Yang terpanjang lebih dulu, agar "sewa" tidak memotong "sewaktu" saat keduanya dicari.
  const pattern = [...words]
    .sort((a, b) => b.length - a.length)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');
  // split dengan satu kelompok tangkap: bagian berindeks ganjil adalah kata yang cocok.
  return text
    .split(new RegExp(`${startOnly ? '(?<![\\p{L}\\p{N}])' : ''}(${pattern})`, 'giu'))
    .map((part, i) => ({ text: part, on: i % 2 === 1 }))
    .filter((part) => part.text);
}
