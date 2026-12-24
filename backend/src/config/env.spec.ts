import { validateEnv } from './env.js';

const base = { DATABASE_URL: 'postgresql://x', JWT_SECRET: 'j'.repeat(32), READER_SECRET: 'r'.repeat(32) };
const production = {
  ...base,
  NODE_ENV: 'production',
  FRONTEND_URL: 'https://documind.test',
  ENCRYPTION_KEY: 'ab'.repeat(32),
};

describe('validateEnv', () => {
  it('menerima pengaturan laptop dan produksi yang lengkap', () => {
    expect(() => validateEnv(base)).not.toThrow();
    expect(() => validateEnv(production)).not.toThrow();
  });

  it.each([
    ['DATABASE_URL is required', { DATABASE_URL: '' }],
    ['JWT_SECRET is required', { JWT_SECRET: 'pendek' }],
    ['READER_SECRET is required', { READER_SECRET: '' }],
    ['FRONTEND_URL is required', { FRONTEND_URL: '' }],
    ['ENCRYPTION_KEY is required', { ENCRYPTION_KEY: '' }],
    ['AI_DAILY_LIMIT must be', { AI_DAILY_LIMIT: 'seratus' }],
    ['ENCRYPTION_KEY must be', { ENCRYPTION_KEY: 'pendek' }],
  ])('server menolak menyala: %s', (message, over) => {
    expect(() => validateEnv({ ...production, ...over })).toThrow(message);
  });
});
