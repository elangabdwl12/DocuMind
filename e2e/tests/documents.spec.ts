import { expect, test } from '@playwright/test';
import { expectOnDashboard, loginViaUi } from './helpers.js';

test('folder dibuat, dipakai dokumen, lalu dihapus tanpa menghapus dokumennya', async ({ page }) => {
  const folder = `Legal ${Date.now()}`;
  await loginViaUi(page, 'maya@harbor.test');
  await expectOnDashboard(page, 'Maya', 'Harbor Studio');
  await page.getByRole('link', { name: 'Documents', exact: true }).click();

  await page.getByRole('button', { name: 'New folder' }).click();
  await page.getByLabel('Folder name').fill(folder);
  await page.getByRole('button', { name: 'Create folder' }).click();
  await expect(page.getByRole('button', { name: `${folder} 0` })).toBeVisible();

  await page.getByRole('button', { name: 'Actions for New starter guide' }).click();
  await page.getByRole('menuitem', { name: 'Edit details' }).click();
  await page.getByLabel('Folder', { exact: true }).selectOption(folder);
  await page.getByLabel('Labels').fill('Onboarding, First week');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('button', { name: `${folder} 1` }).click();
  const rows = page.getByRole('list', { name: 'Documents' }).getByRole('listitem');
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('First week');

  // Saringan ada di alamat, jadi bertahan setelah dimuat ulang.
  await page.reload();
  await expect(rows).toHaveCount(1);

  await page.getByRole('button', { name: `Actions for folder ${folder}` }).click();
  await page.getByRole('menuitem', { name: 'Delete folder' }).click();
  await page.getByRole('button', { name: 'Delete folder' }).click();
  await expect(rows).toHaveCount(7);
  await expect(page.getByRole('button', { name: 'No folder 1' })).toBeVisible();
});

test('Member hanya mengelola unggahannya sendiri, juga lewat API', async ({ page }) => {
  await loginViaUi(page, 'raka@harbor.test');
  await expectOnDashboard(page, 'Raka', 'Harbor Studio');
  await page.goto('/documents');
  await expect(page.getByRole('button', { name: 'Actions for Master services agreement' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Actions for Office lease agreement' })).toHaveCount(0);

  const [workspace] = (await (await page.request.get('/api/workspaces')).json()) as { id: string }[];
  const base = `/api/workspaces/${workspace.id}/documents`;
  const docs = (await (await page.request.get(base)).json()) as { id: string; name: string }[];
  const lease = docs.find((d) => d.name === 'Office lease agreement')!;
  expect((await page.request.delete(`${base}/${lease.id}`)).status()).toBe(403);
  expect((await page.request.patch(`${base}/${lease.id}`, { data: { name: 'Diubah' } })).status()).toBe(403);
});
