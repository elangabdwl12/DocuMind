/**
 * Dijalankan sekali sebelum semua test:
 * 1. buat database documind_e2e jika belum ada,
 * 2. jalankan migrasi Prisma,
 * 3. kosongkan semua data lalu isi ulang data demo, sehingga setiap run mulai dari kondisi yang sama.
 */
import { execSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import pg from 'pg';
import { BACKEND_DIR, E2E_DATABASE_URL, STORAGE_DIR } from './env.js';

export default async function globalSetup() {
  await emptyDatabase(E2E_DATABASE_URL);
  rmSync(STORAGE_DIR, { recursive: true, force: true });
  const env = { ...process.env, DATABASE_URL: E2E_DATABASE_URL, STORAGE_DIR };
  execSync('npx tsx prisma/seed.ts', { cwd: BACKEND_DIR, env, stdio: 'inherit' });
}

/** Langkah 1 dan 2, lalu semua isinya dihapus. */
export async function emptyDatabase(databaseUrl: string) {
  const url = new URL(databaseUrl);
  const dbName = url.pathname.slice(1);
  // Pengaman: hanya boleh memakai database yang namanya jelas untuk test.
  if (!/(e2e|test)/i.test(dbName)) throw new Error(`Menolak memakai database "${dbName}" untuk test e2e`);

  const adminUrl = new URL(url);
  adminUrl.pathname = '/postgres';
  const admin = new pg.Client({ connectionString: adminUrl.toString() });
  await admin.connect();
  const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
  if (exists.rowCount === 0) await admin.query(`CREATE DATABASE "${dbName}"`);
  await admin.end();

  const env = { ...process.env, DATABASE_URL: databaseUrl };
  execSync('npx prisma migrate deploy', { cwd: BACKEND_DIR, env, stdio: 'inherit' });

  // User dan Workspace adalah induk semua tabel lain (onDelete: Cascade), jadi CASCADE mengosongkan semuanya.
  const db = new pg.Client({ connectionString: databaseUrl });
  await db.connect();
  await db.query('TRUNCATE "User", "Workspace" CASCADE');
  await db.end();
}
