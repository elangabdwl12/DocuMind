import { SecretBox } from './secret-box.js';

describe('SecretBox', () => {
  beforeEach(() => vi.stubEnv('ENCRYPTION_KEY', 'ab'.repeat(32)));
  afterEach(() => vi.unstubAllEnvs());

  it('membuka kembali rahasia, dan hasil enkripsinya selalu berbeda', () => {
    const box = new SecretBox();
    const sealed = box.seal('kunci-rahasia', 'w1');
    expect(sealed).not.toContain('kunci');
    expect(box.seal('kunci-rahasia', 'w1')).not.toBe(sealed);
    expect(new SecretBox().open(sealed, 'w1')).toBe('kunci-rahasia');
  });

  it('menolak workspace lain, isi yang diubah, dan kunci yang salah', () => {
    const sealed = new SecretBox().seal('kunci-rahasia', 'w1');
    expect(() => new SecretBox().open(sealed, 'w2')).toThrow();
    const parts = sealed.split('.');
    parts[3] = Buffer.from('diubah orang!').toString('base64url');
    expect(() => new SecretBox().open(parts.join('.'), 'w1')).toThrow();
    vi.stubEnv('ENCRYPTION_KEY', 'cd'.repeat(32));
    expect(() => new SecretBox().open(sealed, 'w1')).toThrow();
  });
});
