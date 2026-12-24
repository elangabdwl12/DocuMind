import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { BACKEND_DIR } from '../env.js';
import { expectOnDashboard, loginViaUi } from './helpers.js';

const demo = (file: string) => readFileSync(`${BACKEND_DIR}/demo/${file}.pdf`);
const pdf = (name: string, buffer: Buffer) => ({ name, mimeType: 'application/pdf', buffer });

test('PDF diunggah, dibaca layanan Python, lalu kalimatnya disorot di halaman yang benar', async ({ page }) => {
  const name = `Sewa kantor ${Date.now()}`;
  await loginViaUi(page, 'raka@harbor.test');
  await expectOnDashboard(page, 'Raka', 'Harbor Studio');
  await page.getByRole('link', { name: 'Documents', exact: true }).click();
  await page.getByRole('button', { name: /^Contracts/ }).click();
  await expect(page.getByRole('button', { name: /^Contracts/, pressed: true })).toBeVisible();
  await page
    .getByLabel('Choose PDF files')
    .setInputFiles([
      pdf(`${name}.pdf`, demo('office-lease-agreement')),
      pdf(`${name} pindaian.pdf`, demo('supplier-invoice-scan')),
      pdf('palsu.pdf', Buffer.from('<html>bukan PDF</html>')),
    ]);

  const rows = page.getByRole('list', { name: 'Documents' }).getByRole('listitem');
  await expect(rows.filter({ hasText: `${name} pindaian` })).toContainText('This PDF is a scanned image');
  const row = rows.filter({ has: page.getByRole('link', { name, exact: true }) });
  await expect(row).toContainText('Ready');
  await expect(row).toContainText('Contracts');
  await expect(page.getByText('This file is damaged or is not a real PDF')).toBeVisible();
  await expect(rows.filter({ hasText: 'palsu' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Notifications, 2 unread' }).click();
  await page.getByRole('menuitem', { name: new RegExp(`${name} Ready to open, 6 pages`) }).click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  await expect(page.getByText('Page 1 of 6')).toBeVisible();
  await page.getByRole('button', { name: 'Text', exact: true }).last().click();
  await page.getByRole('button', { name: /The Tenant may end this lease early/ }).click();
  await expect(page.getByText('Page 4 of 6')).toBeVisible();

  // Kotak dari Python dibandingkan dengan letak huruf menurut PDF.js: dua pembaca yang tidak saling tahu.
  const text = page.locator('[data-page="4"]').getByText('Ending the lease early');
  const mark = page.getByTestId('highlight').locator('span').first();
  await expect(async () => {
    const [a, b] = [(await text.boundingBox())!, (await mark.boundingBox())!];
    expect(Math.abs(a.x - b.x)).toBeLessThan(8);
    expect(Math.abs(a.x + a.width - (b.x + b.width))).toBeLessThan(8);
    expect(Math.abs(a.y + a.height / 2 - (b.y + b.height / 2))).toBeLessThan(8);
  }).toPass();

  // Alamatnya mengingat kalimat yang dipilih.
  await page.reload();
  await expect(page.getByText('Page 4 of 6')).toBeVisible();
});

test('berkas yang dihapus tidak bisa dibuka lagi, dan orang tanpa akun ditolak', async ({
  page,
  playwright,
  baseURL,
}) => {
  await loginViaUi(page, 'dewi@harbor.test');
  await expectOnDashboard(page, 'Dewi', 'Harbor Studio');
  const [workspace] = (await (await page.request.get('/api/workspaces')).json()) as { id: string }[];
  const base = `/api/workspaces/${workspace.id}/documents`;
  const data = demo('new-starter-guide');
  const created = await page.request.post(base, { data: { name: 'Sementara', sizeBytes: data.length } });
  const { id } = (await created.json()) as { id: string };
  expect((await page.request.put(`${base}/${id}/file`, { data })).status()).toBe(200);
  expect(await (await page.request.get(`${base}/${id}/file`)).body()).toEqual(data);

  const guest = await playwright.request.newContext({ baseURL });
  expect((await guest.get(`${base}/${id}/file`)).status()).toBe(401);
  await guest.dispose();

  expect((await page.request.delete(`${base}/${id}`)).status()).toBe(204);
  expect((await page.request.get(`${base}/${id}/file`)).status()).toBe(404);
});
