import 'dotenv/config';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { PrismaExceptionFilter } from './common/filters/prisma-exception.filter.js';

/**
 * Membuat aplikasi NestJS lengkap dengan pengaturan keamanan, validasi, dan CORS.
 * Dipisah dari main.ts agar bisa dipakai ulang (test, serverless).
 */
export async function createApp() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.use(helmet());
  app.use(cookieParser());

  // Jumlah proxy di depan server, agar IP asli pengguna terbaca (untuk rate limiting).
  // Tanpa proxy harus 0: kalau tidak, siapa pun bisa mengaku sebagai IP lain lewat header X-Forwarded-For.
  const trustProxy = process.env.TRUST_PROXY ?? '0';
  app.set('trust proxy', trustProxy === 'true' ? true : Number(trustProxy));

  // Respons API berisi data pribadi: jangan disimpan di cache browser/CDN.
  app.use((_req: unknown, res: { setHeader(k: string, v: string): void }, next: () => void) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.setGlobalPrefix('api');
  app.enableCors({ origin: process.env.FRONTEND_URL ?? 'http://localhost:5177', credentials: true });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new PrismaExceptionFilter());

  return app;
}
