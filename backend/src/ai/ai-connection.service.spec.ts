import { SecretBox } from '../common/crypto/secret-box.js';
import type { CurrentMembership } from '../common/decorators/current-user.decorator.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { AiConnectionService } from './ai-connection.service.js';
import { AiError, type Gemini } from './gemini.js';

const maya = { workspaceId: 'w1', userId: 'u1', role: 'OWNER' } as CurrentMembership;
const KEY = 'AIzaContohKunci1234567890';

function setup() {
  const aiConnection = { upsert: vi.fn(), findUnique: vi.fn() };
  const gemini = { embed: vi.fn().mockResolvedValue([[]]) };
  const service = new AiConnectionService(
    { aiConnection } as unknown as PrismaService,
    new SecretBox(),
    gemini as unknown as Gemini,
  );
  return { aiConnection, gemini, service };
}

describe('AiConnectionService', () => {
  beforeEach(() => vi.stubEnv('ENCRYPTION_KEY', 'ab'.repeat(32)));
  afterEach(() => vi.unstubAllEnvs());

  it('menyimpan kunci terenkripsi yang hanya bisa dibuka untuk workspace yang sama', async () => {
    const { aiConnection, service } = setup();
    await service.connect(maya, KEY);
    const { secret, hint } = aiConnection.upsert.mock.calls[0][0].create;
    expect(secret).not.toContain(KEY);
    expect(hint).toBe('7890');
    aiConnection.findUnique.mockResolvedValue({ secret });
    expect(await service.openKey('w1')).toBe(KEY);
    await expect(service.openKey('w2')).rejects.toThrow('Enter it again');
  });

  it('kunci yang ditolak Gemini tidak disimpan', async () => {
    const { aiConnection, gemini, service } = setup();
    gemini.embed.mockRejectedValue(new AiError('Gemini does not accept this API key'));
    await expect(service.connect(maya, KEY)).rejects.toMatchObject({ status: 400 });
    expect(aiConnection.upsert).not.toHaveBeenCalled();
  });
});
