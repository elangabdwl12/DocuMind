import { expect, type Page, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { BACKEND_DIR, FAKE_GEMINI_KEY } from '../env.js';
import { expectOnDashboard, loginViaUi, queryOne } from './helpers.js';

interface Found {
  results: { match: string; page: number; text: string; document: { name: string } }[];
}

/** Lewat API, dengan sesi login milik halaman ini. */
async function searchApi(page: Page, q: string, mode = 'all') {
  const [workspace] = (await (await page.request.get('/api/workspaces')).json()) as { id: string }[];
  const res = await page.request.get(`/api/workspaces/${workspace.id}/search?${new URLSearchParams({ q, mode })}`);
  expect(res.status()).toBe(200);
  return ((await res.json()) as Found).results;
}

test('tanpa AI yang dicari kata persis; setelah Gemini terhubung, makna yang sama ikut ditemukan', async ({ page }) => {
  await loginViaUi(page, 'maya@harbor.test');
  await expectOnDashboard(page, 'Maya', 'Harbor Studio');
  await page.getByRole('link', { name: 'Search', exact: true }).click();
  // Dashboard punya kotak dengan label yang sama, jadi tunggu halaman Search tampil sebelum mengetik.
  await expect(page.getByRole('heading', { name: 'Search', level: 1 })).toBeVisible();
  await page.getByLabel('Search inside documents').fill('stop renting');
  await page.getByRole('button', { name: 'Find' }).click();
  await expect(page.getByText('No passage found')).toBeVisible();

  await page.getByRole('link', { name: 'Connect Gemini to search by meaning' }).click();
  await page.getByLabel('Gemini API key').fill('kunci-yang-salah-1234567890');
  await page.getByRole('button', { name: 'Connect Gemini' }).click();
  await expect(page.getByText('Gemini does not accept this API key')).toBeVisible();
  await page.getByLabel('Gemini API key').fill(FAKE_GEMINI_KEY);
  await page.getByRole('button', { name: 'Connect Gemini' }).click();
  await expect(page.getByText(/^(\d+) of \1 passages can be found by meaning/)).toBeVisible();

  // Kunci tersimpan terenkripsi, dan tidak pernah dikirim balik ke browser.
  const { secret } = await queryOne<{ secret: string }>('SELECT secret FROM "AiConnection"');
  expect(secret).not.toContain(FAKE_GEMINI_KEY);

  await page.goto('/search?q=stop+renting');
  const lease = page.getByRole('link', { name: /Office lease agreement, page 4/ }).first();
  await expect(lease).toContainText('Same meaning');
  await lease.click();
  await expect(page.getByText('Page 4 of 6')).toBeVisible();
  await expect(page.getByTestId('highlight')).toBeVisible();

  // Kembali ke hasil yang sama, lalu hanya kata persis.
  await page.goBack();
  await page.getByRole('button', { name: 'Exact words only' }).click();
  await expect(page.getByText('No passage found')).toBeVisible();
});

test('pencarian kata: imbuhan, angka, tanda khusus, dan urutan', async ({ page }) => {
  await loginViaUi(page, 'raka@harbor.test');
  await expectOnDashboard(page, 'Raka', 'Harbor Studio');
  const texts = async (q: string) => (await searchApi(page, q, 'words')).map((r) => r.text.toLowerCase());

  for (const text of await texts('laptop lost')) expect(text).toMatch(/lost[^]*laptop|laptop[^]*lost/);
  expect((await texts('$1,860')).join()).toContain('$1,860');
  expect((await texts('nsured')).length).toBeGreaterThan(0);
  // Potongan yang memuatnya di awal kata didahulukan.
  expect((await texts('clien'))[0]).toMatch(/\bclien/);
  // Tanda milik SQL dan regex dibaca sebagai teks biasa, bukan "cocok dengan apa saja".
  for (const q of ["100%' OR 1=1", 'a%b', 'x_y', 'a\\b', '(((', '.*.*']) expect(await texts(q)).toEqual([]);
});

test('dokumen baru ikut disiapkan, dan workspace lain tidak pernah muncul', async ({ page }) => {
  await loginViaUi(page, 'dewi@harbor.test');
  await expectOnDashboard(page, 'Dewi', 'Harbor Studio');
  await page.getByRole('link', { name: 'Documents', exact: true }).click();
  const name = `Panduan ${Date.now()}`;
  await page.getByLabel('Choose PDF files').setInputFiles({
    name: `${name}.pdf`,
    mimeType: 'application/pdf',
    buffer: readFileSync(`${BACKEND_DIR}/demo/new-starter-guide.pdf`),
  });
  await expect
    .poll(async () => {
      const { waiting } = await queryOne<{ waiting: number }>(
        `SELECT count(*) FILTER (WHERE c.embedding IS NULL)::int + (count(*) = 0)::int AS waiting
         FROM "Chunk" c JOIN "Document" d ON d.id = c."documentId" WHERE d.name = $1`,
        [name],
      );
      return waiting;
    })
    .toBe(0);
  expect((await searchApi(page, 'computer')).some((r) => r.document.name === name)).toBe(true);

  // Workspace baru dengan akun yang sama: kosong, walau vektor workspace lain sangat mirip.
  const other = (await (await page.request.post('/api/workspaces', { data: { name: 'Lain' } })).json()) as {
    id: string;
  };
  const connected = await page.request.put(`/api/workspaces/${other.id}/ai`, { data: { key: FAKE_GEMINI_KEY } });
  expect(connected.status()).toBe(200);
  for (const mode of ['all', 'words']) {
    const res = await page.request.get(`/api/workspaces/${other.id}/search?q=lease&mode=${mode}`);
    expect(((await res.json()) as Found).results).toEqual([]);
  }

  // Anggota biasa tidak bisa mengganti atau memutus kuncinya.
  await page.context().clearCookies();
  await loginViaUi(page, 'noah@harbor.test');
  await expectOnDashboard(page, 'Noah', 'Harbor Studio');
  const [harbor] = (await (await page.request.get('/api/workspaces')).json()) as { id: string }[];
  expect((await page.request.delete(`/api/workspaces/${harbor.id}/ai`)).status()).toBe(403);
  expect((await page.request.get(`/api/workspaces/${other.id}/search?q=lease`)).status()).toBe(404);
});
