import { JwtService } from '@nestjs/jwt';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileLinks } from './file-links.js';
import { FileStorage } from './file-storage.js';

describe('FileStorage', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'documind-'));
    vi.stubEnv('STORAGE_DIR', dir);
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    await rm(dir, { recursive: true });
  });

  it('menyimpan, membuka, dan menghapus berkas tanpa sisa', async () => {
    const storage = new FileStorage();
    await storage.save('w1', 'd1', Buffer.from('isi'));
    const file = (await storage.open('w1', 'd1'))!;
    expect(file.size).toBe(3);
    expect(Buffer.concat(await file.stream.toArray()).toString()).toBe('isi');
    expect(await readdir(join(dir, 'w1'))).toEqual(['d1.pdf']);
    await storage.remove('w1', 'd1');
    expect(await storage.open('w1', 'd1')).toBeNull();
    await expect(storage.remove('w1', 'd1')).resolves.toBeUndefined();
  });
});

describe('FileLinks', () => {
  beforeEach(() => void vi.stubEnv('JWT_SECRET', 's'.repeat(32)));
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it('tautan hanya berlaku lima menit, dan token login tidak bisa dipakai sebagai tautan', async () => {
    const jwt = new JwtService({ secret: 's'.repeat(32) });
    const links = new FileLinks(jwt);
    const token = (await links.create({ workspaceId: 'w1', documentId: 'd1' })).split('/').at(-1)!;
    expect(await links.verify(token)).toMatchObject({ workspaceId: 'w1', documentId: 'd1' });
    await expect(jwt.verifyAsync(token)).rejects.toThrow();
    expect(await links.verify(await jwt.signAsync({ sub: 'u1' }))).toBeNull();
    vi.useFakeTimers({ now: Date.now() + 6 * 60_000 });
    expect(await links.verify(token)).toBeNull();
  });
});
