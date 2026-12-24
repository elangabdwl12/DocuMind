import { type APIRequestContext, expect, test } from '@playwright/test';
import { loginViaUi } from '../tests/helpers.js';

const signIn = async (request: APIRequestContext, email: string) => {
  expect((await request.post('/api/auth/login', { data: { email, password: 'demo1234' } })).status()).toBe(200);
  const [workspace] = (await (await request.get('/api/workspaces')).json()) as { id: string }[];
  return `/api/workspaces/${workspace.id}`;
};

test('pengunjung bertanya ke AI dan membuka sumbernya di PDF', async ({ page }) => {
  const problems: string[] = [];
  // 401 sebelum masuk memang wajar: aplikasi bertanya dulu apakah sesinya masih ada.
  page.on('console', (m) => m.type() === 'error' && !m.text().includes('401') && problems.push(m.text()));
  await page.goto('/login');
  await expect(page.getByRole('link', { name: 'Create an account' })).toHaveCount(0);
  await loginViaUi(page, 'maya@harbor.test');
  await expect(page.getByText(/Online demo with sample documents/)).toBeVisible();

  await page.getByRole('link', { name: 'Ask', exact: true }).first().click();
  // Pertanyaan contoh dijawab dari yang tersimpan, bukan dari Gemini palsu.
  await page.getByRole('button', { name: 'Can we end the office lease early?' }).click();
  await expect(page.getByText(/after the first 12 months and with 60 days/).first()).toBeVisible();

  await page.getByLabel('Ask about any document').fill('Can we stop renting early?');
  await page.keyboard.press('Enter');
  await expect(page.getByText(/Yes, the document covers this/)).toBeVisible();
  await page
    .getByRole('link', { name: /^Source 1: Office lease agreement, page \d/ })
    .last()
    .click();
  await expect(page.getByTestId('highlight')).toBeVisible();
  // CSP yang terlalu ketat akan muncul di sini.
  expect(problems).toEqual([]);
});

test('unggah dimatikan dan kunci AI tidak bisa diganti', async ({ page }) => {
  await page.goto('/login');
  await loginViaUi(page, 'maya@harbor.test');
  await page.getByRole('link', { name: 'Documents', exact: true }).first().click();
  await page.getByRole('button', { name: 'Upload PDF' }).first().click();
  await expect(page.getByText('Uploading is turned off in the online demo')).toBeVisible();
  await page.goto('/settings');
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  await expect(page.getByLabel(/Gemini API key/)).toHaveCount(0);
});

test('semua yang mengubah data bersama ditolak server', async ({ request }) => {
  const base = await signIn(request, 'dewi@harbor.test');
  const doc = `${base}/documents/demo-office-lease-agreement`;
  const denied = [
    request.post('/api/auth/register', { data: { name: 'Budi', email: 'budi@x.test', password: 'rahasia123' } }),
    request.patch('/api/auth/password', { data: { currentPassword: 'demo1234', newPassword: 'rahasia123' } }),
    request.post('/api/workspaces', { data: { name: 'Baru' } }),
    request.patch(base, { data: { name: 'Baru' } }),
    request.post(`${base}/invites`),
    request.post(`${base}/folders`, { data: { name: 'Baru' } }),
    request.patch(`${base}/folders/demo-contracts`, { data: { name: 'Baru' } }),
    request.delete(`${base}/folders/demo-contracts`),
    request.post(`${base}/documents`, { data: { name: 'Baru', sizeBytes: 10 } }),
    request.patch(doc, { data: { name: 'Baru' } }),
    request.post(`${doc}/read`),
    request.delete(doc),
    request.put(`${base}/ai`, { data: { key: 'AIzaContohKunci1234567890' } }),
    request.delete(`${base}/ai`),
  ];
  for (const response of await Promise.all(denied)) expect(response.status(), response.url()).toBe(403);
  expect((await request.get(`${doc}/file`)).headers()['content-type']).toBe('application/pdf');
});

test('pengunjung lain dengan akun yang sama tidak melihat pertanyaanku, dan jatahnya terbatas', async ({
  playwright,
  baseURL,
}) => {
  const visitor = (ip: string, country = 'ID') =>
    playwright.request.newContext({
      baseURL,
      extraHTTPHeaders: { 'x-forwarded-for': ip, 'x-vercel-ip-country': country },
    });
  const [me, other, europe] = [
    await visitor('203.0.113.1'),
    await visitor('203.0.113.2'),
    await visitor('203.0.113.3', 'DE'),
  ];
  const url = `${await signIn(me, 'noah@harbor.test')}/questions`;
  await signIn(other, 'noah@harbor.test');
  await signIn(europe, 'noah@harbor.test');
  const ask = (who: APIRequestContext, text: string) => who.post(url, { data: { text } });
  const seen = async (who: APIRequestContext) =>
    ((await (await who.get(url)).json()) as { text: string }[]).map((q) => q.text);

  for (let i = 1; i <= 10; i++) expect((await ask(me, `Rent question ${i}`)).status()).toBe(200);
  // Menghapus riwayat tidak mengembalikan jatah, dan pertanyaan contoh tidak ikut terhapus.
  expect(await seen(me)).toContain('Rent question 10');
  expect(await seen(other)).not.toContain('Rent question 10');
  expect((await me.delete(url)).status()).toBe(204);
  expect(await seen(me)).toContain('How many days of paid leave do I have?');
  expect((await ask(me, 'One more rent question')).status()).toBe(429);
  expect((await ask(me, 'How many days of paid leave do I have?')).status()).toBe(200);

  expect((await ask(other, 'Rent question')).status()).toBe(200);
  expect((await ask(europe, 'Rent question')).status()).toBe(403);
  expect((await ask(europe, 'Can we end the office lease early?')).status()).toBe(200);
  await Promise.all([me, other, europe].map((c) => c.dispose()));
});
