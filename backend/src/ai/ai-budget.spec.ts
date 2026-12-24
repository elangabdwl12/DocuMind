import type { PrismaService } from '../prisma/prisma.service.js';
import { AiBudget } from './ai-budget.js';

function setup(workspace: number, visitor = 0) {
  const aiUsage = {
    count: vi.fn(({ where }: { where: { visitorId?: string } }) =>
      Promise.resolve(where.visitorId ? visitor : workspace),
    ),
    deleteMany: vi.fn(),
    create: vi.fn(),
  };
  const tx = { aiUsage, $queryRaw: vi.fn() };
  const prisma = { $transaction: (run: (t: typeof tx) => unknown) => run(tx) };
  return { aiUsage, budget: new AiBudget(prisma as unknown as PrismaService) };
}
const visitor = { sessionId: 's1', visitorId: 'v1', aiAllowed: true };

describe('AiBudget', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('mencatat pemakaian selama jatah workspace masih ada', async () => {
    vi.stubEnv('AI_DAILY_LIMIT', '5');
    const { aiUsage, budget } = setup(4);
    await budget.spend('w1', null);
    expect(aiUsage.create).toHaveBeenCalledWith({ data: { workspaceId: 'w1', visitorId: null } });
    await expect(setup(5).budget.spend('w1', null)).rejects.toMatchObject({ status: 429 });
  });

  it('demo online: satu pengunjung paling banyak 10 kali', async () => {
    await setup(50, 9).budget.spend('w1', visitor);
    const { aiUsage, budget } = setup(50, 10);
    await expect(budget.spend('w1', visitor)).rejects.toMatchObject({ status: 429 });
    expect(aiUsage.create).not.toHaveBeenCalled();
  });

  it('demo online: menolak negara yang mewajibkan paket berbayar', async () => {
    await expect(setup(0).budget.spend('w1', { ...visitor, aiAllowed: false })).rejects.toMatchObject({ status: 403 });
  });
});
