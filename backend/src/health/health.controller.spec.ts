import { HealthController } from './health.controller.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { Response } from 'express';

function fakeRes() {
  const res = { statusCode: 200, status: vi.fn() };
  res.status.mockImplementation((code: number) => {
    res.statusCode = code;
    return res;
  });
  return res;
}

describe('HealthController', () => {
  it('liveness selalu ok', () => {
    const prisma = {} as PrismaService;
    expect(new HealthController(prisma).live()).toMatchObject({ status: 'ok' });
  });

  it('melaporkan ok saat database terjangkau', async () => {
    const prisma = { $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]) } as unknown as PrismaService;
    const res = fakeRes();
    const result = await new HealthController(prisma).ready(res as unknown as Response);
    expect(result).toMatchObject({ status: 'ok', database: 'up' });
    expect(res.status).not.toHaveBeenCalled();
  });

  it('melaporkan degraded dan 503 saat database tidak terjangkau', async () => {
    const prisma = { $queryRaw: vi.fn().mockRejectedValue(new Error('down')) } as unknown as PrismaService;
    const res = fakeRes();
    const result = await new HealthController(prisma).ready(res as unknown as Response);
    expect(result).toMatchObject({ status: 'degraded', database: 'down' });
    expect(res.statusCode).toBe(503);
  });
});
