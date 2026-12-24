import { cn, initials } from './utils';

describe('cn', () => {
  it('menggabungkan class dan membuang yang bertabrakan', () => {
    expect(cn('px-2', undefined, 'px-4')).toBe('px-4');
  });
});

describe('initials', () => {
  it('mengambil dua huruf pertama nama', () => {
    expect(initials('Pengguna Demo')).toBe('PD');
    expect(initials('Sari')).toBe('S');
  });
});
