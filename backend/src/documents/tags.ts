/** Rapikan label: spasi dibuang, dan "Legal" sama dengan "legal" (penulisan pertama yang dipakai). */
export function cleanTags(tags: string[]) {
  const seen = new Map<string, string>();
  for (const raw of tags) {
    const tag = raw.trim().replace(/\s+/g, ' ');
    if (tag && !seen.has(tag.toLowerCase())) seen.set(tag.toLowerCase(), tag);
  }
  return [...seen.values()];
}
