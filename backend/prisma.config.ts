// Konfigurasi Prisma CLI. Sejak Prisma 7, alamat database dibaca dari .env di sini,
// bukan ditulis di schema.prisma.
import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// Migrasi butuh koneksi langsung. Di Neon, alamat langsung sama dengan alamat pooled tanpa "-pooler".
// Boleh kosong: npm install menjalankan prisma generate, yang tidak butuh database, sebelum .env dibuat.
const directUrl = (process.env.DATABASE_URL ?? '').replace(/-pooler(?=[^@/]*\.neon\.tech)/, '');

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: directUrl,
  },
});
