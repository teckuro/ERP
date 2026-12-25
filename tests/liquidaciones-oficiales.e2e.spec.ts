import { expect, test } from '@playwright/test';

import { isE2eNominaRealEnabled } from './helpers/e2e-env';
import { esperarLiquidaciones } from './helpers/liquidaciones-oficiales-e2e';

const realEnabled =
  process.env['E2E_LIQUIDACIONES_REAL'] === '1' &&
  isE2eNominaRealEnabled() &&
  !!process.env['E2E_SUPABASE_AUTH_EMAIL'] &&
  !!process.env['E2E_SUPABASE_AUTH_PASSWORD'] &&
  !!process.env['E2E_NOMINA_PERIODO'];

test.describe('liquidaciones oficiales', () => {
  test.skip(!realEnabled, 'E2E real omitido: faltan flags/credenciales de entorno controlado.');
  test.describe.configure({ timeout: 120_000 });

  test('abre las liquidaciones del período pedido', async ({ page }) => {
    const periodo = process.env['E2E_NOMINA_PERIODO']!;

    await page.goto('/login?returnUrl=/remuneraciones/liquidaciones');
    await page.locator('#login-email').fill(process.env['E2E_SUPABASE_AUTH_EMAIL']!);
    await page.locator('#login-password').fill(process.env['E2E_SUPABASE_AUTH_PASSWORD']!);
    await page.getByRole('button', { name: 'Ingresar', exact: true }).click();
    await page.waitForURL('**/remuneraciones/liquidaciones', { timeout: 60_000 });

    await page.goto(`/remuneraciones/liquidaciones?periodo=${encodeURIComponent(periodo)}`);
    await esperarLiquidaciones(page);
    await expect(page.getByTestId('cabecera-versiones')).toBeVisible();
  });
});
