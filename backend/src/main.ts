import { Logger } from '@nestjs/common';
import { createApp } from './app.factory.js';

/** Titik awal backend saat dijalankan sebagai server biasa. Jalankan: npm run start:dev */
async function bootstrap() {
  const app = await createApp();
  const port = Number(process.env.PORT ?? 3003);
  app.enableShutdownHooks(); // tutup koneksi database dengan rapi saat server dimatikan
  await app.listen(port);
  Logger.log(`DocuMind API berjalan di http://localhost:${port}/api`, 'Bootstrap');
}
void bootstrap();
