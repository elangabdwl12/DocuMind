import './config/vercel-env.js';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Logger } from '@nestjs/common';
import { waitUntil } from '@vercel/functions';
import { createApp } from './app.factory.js';
import { resetDemoDaily } from './demo/reset-demo.js';
import { PrismaService } from './prisma/prisma.service.js';

/**
 * Titik masuk demo online di Vercel. Aplikasi NestJS yang sama dengan main.ts, dibuat sekali per instance lalu
 * dipakai ulang. Hanya untuk mode demo: unggahan butuh disk dan layanan pembaca PDF, yang tidak ada di sini.
 */
type Handler = (req: IncomingMessage, res: ServerResponse) => void;

const CHECK_EVERY_MS = 10 * 60_000;
const logger = new Logger('Demo');
let app: ReturnType<typeof build> | undefined;
let checkedAt = 0;

async function build() {
  if (process.env.DEMO_MODE !== 'true') throw new Error('The Vercel version only runs with DEMO_MODE=true');
  const nest = await createApp();
  await nest.init();
  return { handle: nest.getHttpAdapter().getInstance() as Handler, prisma: nest.get(PrismaService) };
}

export default async function vercelHandler(req: IncomingMessage, res: ServerResponse) {
  app ??= build();
  // Gagal menyala (misalnya database sedang bangun): permintaan berikutnya mencoba lagi dari awal.
  app.catch(() => (app = undefined));
  const { handle, prisma } = await app;
  if (Date.now() - checkedAt > CHECK_EVERY_MS) {
    checkedAt = Date.now();
    waitUntil(resetDemoDaily(prisma).catch((e: unknown) => logger.error('Gagal mengembalikan data demo', e)));
  }
  handle(req, res);
}
