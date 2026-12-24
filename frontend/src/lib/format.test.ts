import { formatBytes, relativeTime } from './format';

describe('relativeTime', () => {
  const now = new Date('2026-12-22T12:00:00Z');
  it.each([
    ['2026-12-22T11:59:40Z', 'just now'],
    ['2026-12-22T11:59:00Z', '1 minute ago'],
    ['2026-12-22T09:00:00Z', '3 hours ago'],
    ['2026-12-20T12:00:00Z', '2 days ago'],
    ['2026-12-10T12:00:00Z', 'Dec 10, 2026'],
  ])('%s → %s', (iso, expected) => expect(relativeTime(iso, now)).toBe(expected));
});

describe('formatBytes', () => {
  it.each([
    [17_788, '18 KB'],
    [400_000, '400 KB'],
    [12_600_000, '12.6 MB'],
    [100_000_000, '100 MB'],
  ])('%i byte → %s', (bytes, expected) => expect(formatBytes(bytes)).toBe(expected));
});
