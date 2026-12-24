import { existsSync } from 'node:fs';
import { DEMO_DOCUMENTS } from './demo-data.js';
import { DEMO_CONTENTS, demoFile, demoId } from './demo-files.js';
import { visitorOf } from './visitor.js';

describe('berkas demo', () => {
  it('setiap dokumen contoh punya PDF, dan id lain tidak bisa keluar dari foldernya', () => {
    expect(existsSync(DEMO_CONTENTS)).toBe(true);
    for (const { file } of DEMO_DOCUMENTS) expect(existsSync(demoFile(demoId(file)))).toBe(true);
    for (const id of ['cmxabc', 'demo-../.env', 'demo-a/b', 'demo-']) expect(() => demoFile(id)).toThrow();
  });
});

describe('visitorOf', () => {
  const env = { JWT_SECRET: 's'.repeat(32) } as NodeJS.ProcessEnv;
  const from = (ip: string, country?: string, extra = {}) =>
    visitorOf(
      { ip, headers: { 'x-vercel-ip-country': country }, user: { sessionId: 's1' } } as unknown as Parameters<
        typeof visitorOf
      >[0],
      { ...env, ...extra },
    );

  it('mengenali IP yang sama tanpa menyimpan IP-nya', () => {
    expect(from('1.2.3.4').visitorId).toBe(from('1.2.3.4').visitorId);
    expect(from('1.2.3.4').visitorId).not.toBe(from('1.2.3.5').visitorId);
    expect(JSON.stringify(from('1.2.3.4'))).not.toContain('1.2.3.4');
  });

  it('AI dari Eropa hanya dengan kunci berbayar', () => {
    expect(from('1.1.1.1', 'ID').aiAllowed).toBe(true);
    expect(from('1.1.1.1', 'DE').aiAllowed).toBe(false);
    expect(from('1.1.1.1', 'DE', { DEMO_GEMINI_PAID: 'true' }).aiAllowed).toBe(true);
  });
});
