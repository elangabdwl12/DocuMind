import { defineConfig, devices } from '@playwright/test';
import { existsSync } from 'node:fs';
import {
  API_PORT,
  BACKEND_DIR,
  E2E_DATABASE_URL,
  E2E_DIR,
  FAKE_GEMINI_KEY,
  FRONTEND_DIR,
  GEMINI_PORT,
  JWT_SECRET,
  READER_DIR,
  READER_PORT,
  READER_SECRET,
  STORAGE_DIR,
  WEB_PORT,
} from './env.js';

// Di Windows memakai Microsoft Edge yang sudah terpasang (tanpa unduh browser).
// Di sistem lain memakai Chromium bawaan Playwright (npx playwright install chromium).
const channel = process.env.E2E_CHANNEL ?? (process.platform === 'win32' ? 'msedge' : undefined);

// Python dari reader/.venv jika ada; di GitHub Actions paketnya terpasang langsung.
const venv = `${READER_DIR}/.venv/${process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python'}`;
const python = existsSync(venv) ? `"${venv}"` : 'python';

/**
 * Playwright menyalakan pembaca PDF + Gemini palsu + backend + frontend versi test, lalu membuka browser sungguhan.
 * Semuanya memakai folder dan port sendiri (8103, 8104, 3103, dan 5178), jadi
 * tidak bentrok dengan server development (3003 dan 5177) yang mungkin sedang berjalan.
 */
export default defineConfig({
  testDir: './tests',
  globalSetup: './global-setup.ts',
  fullyParallel: false, // satu database dipakai bersama, jadi test berjalan berurutan
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    locale: 'en-US',
    timezoneId: 'Asia/Jakarta',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], channel } }],
  webServer: [
    {
      name: 'reader',
      command: `${python} -m uvicorn app.main:app --port ${READER_PORT}`,
      cwd: READER_DIR,
      url: `http://localhost:${READER_PORT}/health`,
      timeout: 60_000,
      reuseExistingServer: false,
      env: { READER_SECRET, FILE_ORIGIN: `http://localhost:${API_PORT}` },
    },
    {
      name: 'gemini',
      command: 'node fake-gemini.mjs',
      cwd: E2E_DIR,
      url: `http://localhost:${GEMINI_PORT}`,
      reuseExistingServer: false,
      env: { PORT: String(GEMINI_PORT), FAKE_KEY: FAKE_GEMINI_KEY },
    },
    {
      name: 'backend',
      command: 'npx tsc -p tsconfig.build.json --outDir dist-e2e && node dist-e2e/main.js',
      cwd: BACKEND_DIR,
      url: `http://localhost:${API_PORT}/api/health`,
      timeout: 120_000,
      reuseExistingServer: false,
      env: {
        DATABASE_URL: E2E_DATABASE_URL,
        JWT_SECRET: JWT_SECRET ?? '',
        PORT: String(API_PORT),
        READER_URL: `http://localhost:${READER_PORT}`,
        READER_SECRET,
        API_URL: `http://localhost:${API_PORT}`,
        STORAGE_DIR,
        GEMINI_URL: `http://localhost:${GEMINI_PORT}`,
        FRONTEND_URL: `http://localhost:${WEB_PORT}`,
      },
    },
    {
      name: 'frontend',
      // Versi build produksi (vite preview), sama seperti yang akan di-deploy; proxy /api tetap berlaku.
      command: `npx vite build --outDir dist-e2e && npx vite preview --outDir dist-e2e --port ${WEB_PORT} --strictPort`,
      cwd: FRONTEND_DIR,
      url: `http://localhost:${WEB_PORT}`,
      timeout: 180_000,
      reuseExistingServer: false,
      env: { API_PROXY_TARGET: `http://localhost:${API_PORT}` },
    },
  ],
});
