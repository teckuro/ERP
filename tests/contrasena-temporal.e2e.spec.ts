import { expect, test } from '@playwright/test';

import { ensureLoggedIn } from './helpers/e2e-auth';

/**
 * SEC-13: con contraseña temporal solo se llega a la pantalla de cambio. Se simula la marca en
 * la respuesta de ingreso y la de la Edge Function: no cambia ninguna cuenta de staging.
 */
test.describe('Contraseña temporal', () => {
  test.skip(!process.env['E2E_SUPABASE_AUTH_EMAIL'], 'Requiere credenciales E2E de staging.');
  test.setTimeout(90_000);

  test('obliga a cambiarla antes de entrar', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
    await ensureLoggedIn(page);
    await page.evaluate(() => {
      const sesion = JSON.parse(localStorage.getItem('angular-erp-auth') ?? '{}');
      sesion.user.app_metadata.debe_cambiar_password = true;
      localStorage.setItem('angular-erp-auth', JSON.stringify(sesion));
    });
    await page.route('**/functions/v1/admin-usuarios', (ruta) =>
      ruta.request().method() === 'OPTIONS'
        ? ruta.continue()
        : ruta.fulfill({
            status: 400,
            headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' },
            body: JSON.stringify({ error: 'La nueva contraseña debe ser distinta de la temporal' }),
          }),
    );

    await page.goto('/administracion');
    await expect(page).toHaveURL(/\/actualizar-contrasena$/);
    await expect(page.getByText('Ingresó con una contraseña temporal')).toBeVisible();

    await page.getByLabel('Nueva contraseña', { exact: true }).fill('clave-ficticia-1');
    await page.getByLabel('Confirmar contraseña').fill('clave-ficticia-1');
    await page.getByRole('button', { name: 'Guardar nueva contraseña' }).click();
    await expect(page.getByRole('alert')).toContainText('distinta de la temporal');

    await page.getByRole('button', { name: 'Volver al inicio de sesión' }).click();
    await expect(page).toHaveURL(/\/login/);
  });
});
