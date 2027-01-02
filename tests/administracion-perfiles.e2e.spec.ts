import { expect, test } from '@playwright/test';

import { ensureLoggedIn } from './helpers/e2e-auth';

/** Solo lee: abre un perfil y un usuario, y cierra sin guardar. No guarda nada en staging. */
test.describe('Administrador: perfiles y vista previa del documento', () => {
  test.skip(!process.env['E2E_SUPABASE_AUTH_EMAIL'], 'Requiere credenciales E2E de staging.');
  test.setTimeout(90_000);

  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Ingrese a su cuenta', exact: true })).toBeVisible();
    await ensureLoggedIn(page);
    await page.goto('/administracion');
  });

  test('un perfil muestra su nivel y su acceso por pantalla', async ({ page }) => {
    await page.getByTestId('vista-perfiles').click();
    await page.getByTestId('editar-perfil').first().click();

    const dialogo = page.getByRole('dialog');
    await expect(dialogo.getByLabel('Nivel de acceso')).toBeVisible();
    await expect(dialogo.getByTestId('guardar-perfil')).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(dialogo).toBeHidden();
  });

  test('un usuario no se guarda con un nombre demasiado corto', async ({ page }) => {
    await page.getByTestId('editar-usuario').first().click();
    const dialogo = page.getByRole('dialog');
    await expect(dialogo.getByTestId('restablecer-clave')).toBeVisible();

    await dialogo.getByLabel('Nombre', { exact: true }).fill('Al');
    await dialogo.getByTestId('guardar-usuario').click();
    await expect(dialogo.getByText('al menos 3 caracteres')).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(dialogo).toBeHidden();
  });

  test('la vista previa usa los indicadores del último período', async ({ page }) => {
    const respuesta = page.waitForResponse((r) => r.url().includes('portafolio_parametros_publicos'));
    await page.reload();
    await page.getByTestId('vista-formato').click();
    const { periodos } = (await (await respuesta).json()) as { periodos: { uf: number }[] };

    const hoja = page.locator('app-admin-documento-preview-sheet');
    await expect(hoja).toContainText('Trabajador de ejemplo');
    const ufEntera = Math.trunc(periodos[0].uf).toLocaleString('es-CL');
    await expect(hoja).toContainText(ufEntera);
  });
});
