import { expect, test } from '@playwright/test';
import { expectOnDashboard, loginViaUi, queryOne, registerViaUi, uniqueEmail } from './helpers.js';

test('daftar, buat workspace, lalu undang orang lain', async ({ page, browser }) => {
  const workspaceName = `Test Agency ${Date.now()}`;

  // 1. Owner mendaftar dan membuat workspace pertama.
  await page.goto('/register');
  await registerViaUi(page, 'Sari Owner', uniqueEmail('sari'));
  await expect(page.getByRole('heading', { name: /Create your first workspace/ })).toBeVisible();
  await page.getByLabel('Workspace name').fill(workspaceName);
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await expectOnDashboard(page, 'Sari', workspaceName);
  await expect(page.getByText('No documents yet')).toBeVisible();

  // 2. Owner membuat tautan undangan.
  await page.getByRole('link', { name: 'Team' }).click();
  await page.getByRole('button', { name: 'Create link' }).click();
  const link = await page.getByLabel('New link').inputValue();
  expect(link).toMatch(/\/join\/[A-Za-z0-9_-]{43}$/);

  // 3. Orang lain (browser terpisah, belum punya akun) mendaftar lewat tautan, lalu bergabung.
  const guestContext = await browser.newContext();
  const guest = await guestContext.newPage();
  await guest.goto(link);
  await expect(guest.getByRole('heading', { name: workspaceName })).toBeVisible();
  await guest.getByRole('link', { name: 'Create an account' }).click();
  await registerViaUi(guest, 'Budi Member', uniqueEmail('budi'));
  await guest.getByRole('button', { name: 'Join as Budi' }).click();
  await expectOnDashboard(guest, 'Budi', workspaceName);
  await guestContext.close();

  // 4. Anggota baru tampil sebagai Member di halaman Team milik Owner.
  await page.reload();
  const members = page.getByRole('list', { name: 'Members' });
  await expect(members.getByRole('combobox', { name: 'Role for Budi Member' })).toHaveValue('MEMBER');
});

test('login gagal menampilkan pesan error', async ({ page }) => {
  await loginViaUi(page, 'maya@harbor.test', 'wrongpass1');
  await expect(page.getByRole('alert')).toHaveText('Incorrect email or password');
  await expect(page).toHaveURL(/\/login$/);
});

test('user dari workspace lain mendapat 404 saat menebak ID', async ({ request }) => {
  const register = await request.post('/api/auth/register', {
    data: { name: 'Outsider', email: uniqueEmail('outsider'), password: 'secret123' },
  });
  expect(register.status()).toBe(201);
  const own = (await (await request.post('/api/workspaces', { data: { name: 'Outsider Inc' } })).json()) as {
    id: string;
  };

  const target = await queryOne<{ workspaceId: string; documentId: string }>(
    `SELECT w.id AS "workspaceId", f.id AS "documentId" FROM "Workspace" w
     JOIN "Document" f ON f."workspaceId" = w.id WHERE w.slug = 'harbor-studio' LIMIT 1`,
  );
  for (const path of ['', '/members', '/invites', '/documents', '/folders', '/notifications']) {
    const res = await request.get(`/api/workspaces/${target.workspaceId}${path}`);
    expect(res.status(), path).toBe(404);
  }
  // Workspace milik sendiri, tetapi id dokumen milik orang lain.
  const url = `/api/workspaces/${own.id}/documents/${target.documentId}`;
  expect((await request.patch(url, { data: { name: 'Taken' } })).status()).toBe(404);
  expect((await request.delete(url)).status()).toBe(404);
  for (const path of ['', '/file']) expect((await request.get(url + path)).status(), path).toBe(404);
  expect((await request.put(`${url}/file`, { data: Buffer.from('%PDF-') })).status()).toBe(404);
  expect((await request.get('/api/files/bukan-token')).status()).toBe(404);
});
