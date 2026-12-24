/**
 * Alamat database khusus test end-to-end.
 * Diambil dari DATABASE_URL di backend/.env, tetapi nama database diganti menjadi "documind_e2e",
 * sehingga test tidak pernah menyentuh database development.
 */
import { parse } from 'dotenv';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const BACKEND_DIR = fileURLToPath(new URL('../backend', import.meta.url));
export const READER_DIR = fileURLToPath(new URL('../reader', import.meta.url));
export const FRONTEND_DIR = fileURLToPath(new URL('../frontend', import.meta.url));
export const E2E_DIR = fileURLToPath(new URL('.', import.meta.url));

// Di GitHub Actions tidak ada file .env: nilainya datang dari environment variable workflow.
const envFile = `${BACKEND_DIR}/.env`;
const backendEnv: Record<string, string> = existsSync(envFile) ? parse(readFileSync(envFile)) : {};
export const E2E_DB_NAME = 'documind_e2e';

function e2eDatabaseUrl() {
  const url = new URL(process.env.E2E_DATABASE_URL ?? backendEnv.DATABASE_URL ?? '');
  if (!process.env.E2E_DATABASE_URL) url.pathname = `/${E2E_DB_NAME}`;
  return url.toString();
}
export const E2E_DATABASE_URL = e2eDatabaseUrl();
/** Demo online diuji di databasenya sendiri. */
export const DEMO_DATABASE_URL = E2E_DATABASE_URL.replace(/\/([^/?]+)(\?|$)/, '/$1_demo$2');

export const API_PORT = 3103;
export const WEB_PORT = 5178;
export const READER_PORT = 8103;
export const GEMINI_PORT = 8104;
export const DEMO_PORT = 5179;
/** Kunci yang diterima fake-gemini.mjs. */
export const FAKE_GEMINI_KEY = 'e2e-fake-gemini-key-000001';
/** PDF test disimpan terpisah dari PDF development. */
export const STORAGE_DIR = `${BACKEND_DIR}/storage-e2e`;
/** Hanya dipakai antara dua server test di komputer ini, jadi bukan rahasia. */
export const READER_SECRET = 'e2e-only-reader-secret-0123456789abcdef';
export const JWT_SECRET = process.env.JWT_SECRET ?? backendEnv.JWT_SECRET;
