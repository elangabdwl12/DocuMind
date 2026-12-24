import { expect, test } from '@playwright/test';
import { expectOnDashboard, loginViaUi, queryOne } from './helpers.js';

test('dashboard menghitung tanya jawab semua orang tanpa membocorkan isinya', async ({ page }) => {
  await loginViaUi(page, 'noah@harbor.test');
  await expectOnDashboard(page, 'Noah', 'Harbor Studio');
  const [workspace] = (await (await page.request.get('/api/workspaces')).json()) as { id: string }[];
  const where = `FROM "Question" WHERE "workspaceId" = $1 AND "createdAt" > now() - interval '13 days'`;
  const { n } = await queryOne<{ n: number }>(`SELECT count(*)::int AS n ${where}`, [workspace.id]);
  expect(n).toBeGreaterThan(5);

  const res = await page.request.get(`/api/workspaces/${workspace.id}/insights?timeZone=Asia/Jakarta`);
  const { days } = (await res.json()) as { days: { questions: number }[] };
  expect(days.reduce((sum, d) => sum + d.questions, 0)).toBeGreaterThanOrEqual(n);
  expect(await res.text()).not.toContain('wifi');

  await expect(page.getByText('Answers with a source')).toBeVisible();
  await page.getByRole('link', { name: /^Employee handbook 2026, answers: \d+$/ }).click();
  await expect(page.getByRole('heading', { name: 'Employee handbook 2026', level: 1 })).toBeVisible();

  expect((await page.request.get(`/api/workspaces/${workspace.id}/insights?timeZone=Mars`)).status()).toBe(400);
  expect((await page.request.get('/api/workspaces/bukan-milikku/insights?timeZone=UTC')).status()).toBe(404);
});
