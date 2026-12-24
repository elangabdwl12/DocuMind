import { type APIRequestContext, expect, type Page, test } from '@playwright/test';
import { FAKE_GEMINI_KEY } from '../env.js';
import { expectOnDashboard, loginViaUi, queryOne } from './helpers.js';

async function openHarbor(page: Page, email: string, name: string) {
  await loginViaUi(page, email);
  await expectOnDashboard(page, name, 'Harbor Studio');
  const [workspace] = (await (await page.request.get('/api/workspaces')).json()) as { id: string }[];
  return `/api/workspaces/${workspace.id}`;
}

let api: APIRequestContext;
let url: string;

test.beforeAll(async ({ playwright, baseURL }) => {
  api = await playwright.request.newContext({ baseURL });
  // Dewi (Admin), karena satu akun hanya boleh masuk 5 kali per menit.
  await api.post('/api/auth/login', { data: { email: 'dewi@harbor.test', password: 'demo1234' } });
  const [workspace] = (await (await api.get('/api/workspaces')).json()) as { id: string }[];
  url = `/api/workspaces/${workspace.id}/ai`;
  expect((await api.put(url, { data: { key: FAKE_GEMINI_KEY } })).status()).toBe(200);
  await expect
    .poll(async () => {
      const { passages } = (await (await api.get(url)).json()) as { passages: { total: number; ready: number } };
      return passages.total - passages.ready;
    })
    .toBe(0);
});

// File test lain mulai dari keadaan belum terhubung.
test.afterAll(async () => {
  expect((await api.delete(url)).status()).toBe(204);
  await api.dispose();
});

test('pertanyaan dari dashboard dijawab dengan nomor yang membuka halaman sumbernya', async ({ page }) => {
  const base = await openHarbor(page, 'maya@harbor.test', 'Maya');
  await page.getByLabel('Ask about any document').fill('Can we stop renting early?');
  await page.getByRole('button', { name: 'Ask', exact: true }).click();

  const cite = page.getByRole('link', { name: /^Source 1: Office lease agreement, page \d/ });
  await expect(cite).toBeVisible();
  await expect(page.getByText('Earlier questions: 0.')).toBeVisible();
  await expect(page.getByText('999')).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Sources' }).getByRole('listitem')).toHaveCount(1);

  // Pertanyaan lanjutan membawa percakapan sebelumnya; yang tidak ada jawabannya ditandai.
  await page.getByLabel('Ask about any document').fill('Can we keep a dog?');
  await page.keyboard.press('Enter');
  await expect(page.getByText('I could not find this in your documents.')).toBeVisible();
  await expect(page.getByText('This answer has no source in your documents.')).toBeVisible();

  // Dimuat ulang: percakapan masih ada, dan pertanyaan dari dashboard tidak diajukan lagi.
  await page.reload();
  await expect(page.getByText('Can we stop renting early?')).toHaveCount(1);
  expect(((await (await page.request.get(`${base}/questions`)).json()) as unknown[]).length).toBe(2);

  await cite.click();
  await expect(page.getByTestId('highlight')).toBeVisible();
});

test('ringkasan dan tanya jawab di ruang baca, tanpa meninggalkan dokumennya', async ({ page }) => {
  await openHarbor(page, 'raka@harbor.test', 'Raka');
  await page.getByRole('link', { name: 'Documents', exact: true }).click();
  await page.getByRole('link', { name: 'Office lease agreement', exact: true }).click();
  await page.getByRole('button', { name: 'Summarize' }).click();
  await expect(page.getByText('A short summary from the test service.')).toBeVisible();
  await expect(page.getByText('Made up')).toHaveCount(0);
  await page.getByRole('link', { name: 'First passage, page 1' }).click();
  await expect(page.locator('[data-page="1"]').getByTestId('highlight')).toBeVisible();

  await page.getByRole('button', { name: 'How do we end this lease?' }).click();
  await page.getByRole('link', { name: /^Source 1: Office lease agreement/ }).click();
  await expect(page.getByText(/^Page [2-6] of 6$/)).toBeVisible();
  await expect(page.getByText('Yes, the document covers this')).toBeVisible();

  // Di layar HP, nomor sumber membawa pengguna kembali ke tab dokumen.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Ask', exact: true, pressed: false }).click();
  await page.getByRole('link', { name: 'First passage, page 1' }).click();
  await expect(page.getByRole('button', { name: 'Document', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('pertanyaan orang lain tidak terlihat, dan dokumen workspace lain tidak bisa ditanya', async ({ page }) => {
  const base = await openHarbor(page, 'dewi@harbor.test', 'Dewi');
  expect(await (await page.request.get(`${base}/questions`)).json()).toEqual([]);

  const other = (await (await page.request.post('/api/workspaces', { data: { name: 'Lain' } })).json()) as {
    id: string;
  };
  const { id } = await queryOne<{ id: string }>(`SELECT id FROM "Document" WHERE name = 'Office lease agreement'`);
  const foreign = `/api/workspaces/${other.id}`;
  const asked = await page.request.post(`${foreign}/questions`, { data: { text: 'Rent?', documentId: id } });
  expect(asked.status()).toBe(404);
  const summary = await page.request.post(`${foreign}/documents/${id}/summary`, { data: { lang: 'en' } });
  expect(summary.status()).toBe(404);
});
