import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import type { Response } from 'express';
import { Public } from '../common/decorators/public.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface ReadinessStatus {
  status: 'ok' | 'degraded';
  database: 'up' | 'down';
  time: string;
}

/**
 * Dua jenis pengecekan:
 * - GET /api/health       (liveness)  : proses server hidup. Selalu 200 selama server berjalan.
 * - GET /api/health/ready (readiness) : server siap melayani, termasuk database terjangkau.
 *                                       503 jika database tidak bisa dihubungi.
 */
@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  live() {
    return { status: 'ok', time: new Date().toISOString() };
  }

  @Get('ready')
  async ready(@Res({ passthrough: true }) res: Response): Promise<ReadinessStatus> {
    let database: ReadinessStatus['database'] = 'up';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      database = 'down';
      res.status(HttpStatus.SERVICE_UNAVAILABLE);
    }
    return { status: database === 'up' ? 'ok' : 'degraded', database, time: new Date().toISOString() };
  }
}
