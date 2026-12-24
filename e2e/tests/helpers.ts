import { expect, type Page } from '@playwright/test';
import pg from 'pg';
import { E2E_DATABASE_URL } from '../env.js';

export const DEMO_PASSWORD = 'demo1234';

/** Email unik per run agar test bisa diulang tanpa reset manual. */
export const uniqueEmail = (name: string) => `${name}.${Date.now()}${Math.floor(Math.random() * 1000)}@e2e.test`;

export async function registerViaUi(page: Page, name: string, email: string, password = 'secret123') {
  await page.getByLabel('Full name').fill(name);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Repeat password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
}

export async function loginViaUi(page: Page, email: string, password = DEMO_PASSWORD) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

export async function expectOnDashboard(page: Page, firstName: string, workspaceName: string) {
  await expect(page.getByText(`Welcome back, ${firstName}`)).toBeVisible();
  await expect(
    page.getByRole('button', { name: `Active workspace: ${workspaceName}. Switch workspace` }),
  ).toBeVisible();
}

/** Baca langsung dari database e2e (hanya untuk menyiapkan skenario, bukan untuk memeriksa UI). */
export async function queryOne<T>(sql: string, params: unknown[] = []): Promise<T> {
  const db = new pg.Client({ connectionString: E2E_DATABASE_URL });
  await db.connect();
  try {
    const { rows } = await db.query(sql, params);
    return rows[0] as T;
  } finally {
    await db.end();
  }
}
