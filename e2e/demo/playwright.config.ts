import { defineConfig } from '@playwright/test';
import base from '../playwright.config.js';
import { BACKEND_DIR, DEMO_DATABASE_URL, DEMO_PORT, FAKE_GEMINI_KEY, FRONTEND_DIR, GEMINI_PORT } from '../env.js';

/** Demo online, dijalankan seperti di Vercel. Jalankan: npm run test:demo */
export default defineConfig({
  ...base,
  testDir: '.',
  globalSetup: './global-setup.ts',
  use: { ...base.use, baseURL: `http://localhost:${DEMO_PORT}` },
  webServer: [
    (base.webServer as { name: string }[]).find((s) => s.name === 'gemini') as never,
    {
      name: 'demo',
      command: [
        `cd "${BACKEND_DIR}" && npx tsc -p tsconfig.build.json --outDir dist-demo`,
        `cd "${FRONTEND_DIR}" && npx vite build --outDir dist-demo`,
        `node "${BACKEND_DIR}/../e2e/demo/vercel-like.mjs"`,
      ].join(' && '),
      url: `http://localhost:${DEMO_PORT}/api/health`,
      timeout: 180_000,
      reuseExistingServer: false,
      env: {
        PORT: String(DEMO_PORT),
        DEMO_MODE: 'true',
        DATABASE_URL: DEMO_DATABASE_URL,
        JWT_SECRET: 'e2e-only-demo-secret-0123456789abcdef',
        ENCRYPTION_KEY: 'ab'.repeat(32),
        GEMINI_URL: `http://localhost:${GEMINI_PORT}`,
        DEMO_GEMINI_KEY: FAKE_GEMINI_KEY,
        FRONTEND_URL: `http://localhost:${DEMO_PORT}`,
      },
    },
  ],
});
