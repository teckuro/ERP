import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';

/** Login Supabase si la ruta redirige a `/login` (credenciales en `.env.staging`). */
export async function ensureLoggedIn(page: Page): Promise<void> {
  await loginIfRedirected(page);
  if (await page.getByRole('heading', { name: 'Ingrese a su cuenta', exact: true }).isVisible({ timeout: 500 }).catch(() => false)) {
    await page.reload({ waitUntil: 'networkidle' });
    await loginIfRedirected(page);
  }
}

async function loginIfRedirected(page: Page): Promise<void> {
  const loginHeading = page.getByRole('heading', { name: 'Ingrese a su cuenta', exact: true });
  if (!(await loginHeading.isVisible({ timeout: 1500 }).catch(() => false))) {
    return;
  }

  const email = process.env['E2E_SUPABASE_AUTH_EMAIL'] ?? '';
  const password = process.env['E2E_SUPABASE_AUTH_PASSWORD'] ?? '';
  expect(email, 'Falta E2E_SUPABASE_AUTH_EMAIL para E2E autenticado.').not.toBe('');
  expect(password, 'Falta E2E_SUPABASE_AUTH_PASSWORD para E2E autenticado.').not.toBe('');

  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill(password);
  await page.getByRole('button', { name: 'Ingresar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Ingrese a su cuenta', exact: true })).toBeHidden({ timeout: 45_000 });
  await expect(page.getByRole('button', { name: /^Su cuenta/ })).toBeVisible({ timeout: 45_000 });
  await page.waitForLoadState('networkidle');
}
