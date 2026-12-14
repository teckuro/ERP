import { expect, test } from '@playwright/test';

import { ensureLoggedIn } from './helpers/e2e-auth';

/** Solo lee: abre un perfil, pasa a edición y cancela. No guarda nada en staging. */
test.describe('Administrador: perfiles y vista previa del documento', () => {
  test.skip(!process.env['E2E_SUPABASE_AUTH_EMAIL'], 'Requiere credenciales E2E de staging.');
  test.setTimeout(90_000);

  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
    await ensureLoggedIn(page);
    await page.goto('/administracion');
  });

  test('un perfil se abre en modo lectura y pasa a edición con «Editar»', async ({ page }) => {
    await page.getByRole('button', { name: /^Perfiles/ }).click();
    await page.locator('button.adm-link').first().click();

    const dialogo = page.getByRole('dialog');
    await expect(dialogo.getByRole('button', { name: 'Editar', exact: true })).toBeVisible();
    await expect(dialogo.locator('input, select')).toHaveCount(0);

    await dialogo.getByRole('button', { name: 'Editar', exact: true }).click();
    await expect(dialogo.locator('input[name="nombre"]')).toBeFocused();
    await expect(dialogo.getByRole('button', { name: 'Guardar perfil' })).toBeVisible();

    await dialogo.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await expect(dialogo).toBeHidden();
  });

  test('un usuario permite corregir el nombre y «Guardar cambios» espera un cambio', async ({ page }) => {
    await page.locator('button.adm-link').first().click();
    const dialogo = page.getByRole('dialog');
    const guardar = dialogo.getByRole('button', { name: 'Guardar cambios' });
    await expect(guardar).toBeDisabled();
    await expect(
      dialogo.getByRole('button', { name: 'Enviar enlace para cambiar la contraseña' }),
    ).toBeVisible();

    await dialogo.getByLabel('Nombre completo').fill('Nombre De Prueba');
    await expect(guardar).toBeEnabled();
    await dialogo.getByLabel('Nombre completo').fill('Al');
    await expect(dialogo.getByText('al menos 3 caracteres')).toBeVisible();
    await expect(guardar).toBeDisabled();

    await dialogo.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await expect(dialogo).toBeHidden();
  });

  test('la vista previa usa los indicadores del último período', async ({ page }) => {
    const respuesta = page.waitForResponse((r) => r.url().includes('portafolio_parametros_publicos'));
    await page.getByRole('button', { name: /^Documento/ }).click();
    const { periodos } = (await (await respuesta).json()) as { periodos: { uf: number }[] };

    const hoja = page.locator('app-admin-documento-preview-sheet');
    await expect(hoja).toContainText('Trabajador de ejemplo');
    const ufEntera = Math.trunc(periodos[0].uf).toLocaleString('es-CL');
    await expect(hoja).toContainText(ufEntera);
  });
});
