import { test, expect } from '@playwright/test';

import {
  PESTANAS_PARAMETROS,
  abrirParametros,
  elegirPestanaParametros,
} from './helpers/parametros-workspace-e2e';

/**
 * Smoke UI de Parámetros (sin guardar).
 * Un solo recorrido por sesión para evitar flakiness por recargas sucesivas.
 *
 * Credenciales: `E2E_SUPABASE_AUTH_EMAIL` y `E2E_SUPABASE_AUTH_PASSWORD` en `.env.staging`
 * (misma convención que empleados).
 */
test.describe('parametros: pantalla (sin persistencia)', () => {
  test.describe.configure({ timeout: 180_000 });

  test('smoke: pestañas, panel de la empresa y celular', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await abrirParametros(page);

    for (const pestana of PESTANAS_PARAMETROS) {
      await elegirPestanaParametros(page, pestana);
    }

    await elegirPestanaParametros(page, 'empresa');
    await page.getByTestId('abrir-datos-empresa').first().click();
    await expect(page.locator('#form-datos-empresa')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#form-datos-empresa')).toBeHidden();

    await page.setViewportSize({ width: 390, height: 844 });
    await elegirPestanaParametros(page, 'indicadores');
    const sinScrollHorizontal = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
    );
    expect(sinScrollHorizontal).toBe(true);
  });
});
