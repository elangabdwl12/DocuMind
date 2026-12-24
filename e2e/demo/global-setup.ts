import { execSync } from 'node:child_process';
import { BACKEND_DIR, DEMO_DATABASE_URL, FAKE_GEMINI_KEY } from '../env.js';
import { emptyDatabase } from '../global-setup.js';

/** Data contoh diisi dengan perintah yang sama seperti saat deploy. */
export default async function demoSetup() {
  await emptyDatabase(DEMO_DATABASE_URL);
  const env = {
    ...process.env,
    DATABASE_URL: DEMO_DATABASE_URL,
    DEMO_MODE: 'true',
    DEMO_GEMINI_KEY: FAKE_GEMINI_KEY,
    ENCRYPTION_KEY: 'ab'.repeat(32),
  };
  // Dua kali: deploy berikutnya harus menemukan data yang sama tanpa membuatnya rusak.
  for (let i = 0; i < 2; i++) {
    execSync('npx tsx prisma/seed.ts --demo-only', { cwd: BACKEND_DIR, env, stdio: 'inherit' });
  }
}
