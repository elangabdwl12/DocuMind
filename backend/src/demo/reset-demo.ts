import type { PrismaClient } from '../generated/prisma/client.js';
import { DEMO_WORKSPACE_SLUG, seedDemoData } from './demo-data.js';

const DAY_MS = 24 * 60 * 60_000;

/**
 * Khusus demo online, paling sering sekali sehari: hapus pertanyaan pengunjung dan segarkan tanggal data contoh.
 * Menumpang kunjungan pertama hari itu, jadi tidak perlu penjadwal. updatedAt workspace contoh hanya berubah
 * di sini; syaratnya ada di dalam UPDATE, jadi hanya satu server yang mengerjakannya.
 */
export async function resetDemoDaily(prisma: PrismaClient, now = new Date()) {
  const yesterday = new Date(now.getTime() - DAY_MS);
  const { count } = await prisma.workspace.updateMany({
    where: { slug: DEMO_WORKSPACE_SLUG, updatedAt: { lt: yesterday } },
    data: { updatedAt: now },
  });
  if (!count) return false;
  await prisma.question.deleteMany({ where: { sessionId: { not: null }, createdAt: { lt: yesterday } } });
  await seedDemoData(prisma, now);
  return true;
}
