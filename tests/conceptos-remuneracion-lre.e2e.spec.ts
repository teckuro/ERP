import { expect, test } from '@playwright/test';

import { nominasAdminGeneradorCredentialsReady } from './helpers/nominas-admin-generador-e2e';

const TIMEOUT_MS = 90_000;

/** Solo lectura: abre un concepto y no guarda. */
test.describe('Conceptos: código del Libro de remuneraciones', () => {
  test.skip(
    !nominasAdminGeneradorCredentialsReady(),
    'Requiere E2E_SUPABASE_AUTH_EMAIL y E2E_SUPABASE_AUTH_PASSWORD.',
  );

  test('CONC-LRE-E2E-01: el código se ve en el listado y en el panel', async ({ page }) => {
    test.setTimeout(TIMEOUT_MS);
    page.setDefaultTimeout(TIMEOUT_MS);
    await page.goto('/remuneraciones/conceptos');
    await expect(page.getByRole('columnheader', { name: 'Código del libro' })).toBeVisible();
    await page.getByTestId('abrir-concepto').first().click();
    await expect(page.locator('app-panel-concepto')).toContainText('Código del libro');
  });
});
