import { expect, test } from '@playwright/test';

import { ensureLoggedIn } from './helpers/e2e-auth';
import { nominasAdminGeneradorCredentialsReady } from './helpers/nominas-admin-generador-e2e';

/** CONC-SIS-01: solo lectura, no guarda ni elimina nada. */
test.describe('Conceptos de sistema', () => {
  test.skip(
    !nominasAdminGeneradorCredentialsReady(),
    'Requiere E2E_SUPABASE_AUTH_EMAIL y E2E_SUPABASE_AUTH_PASSWORD.',
  );

  test('los tres conceptos base solo se consultan y «Horas extra» se registra a mano', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Ingrese a su cuenta', exact: true })).toBeVisible();
    await ensureLoggedIn(page);
    await page.goto('/remuneraciones/conceptos');

    for (const nombre of ['Sueldo base', 'Horas extra', 'Gratificación']) {
      const fila = page
        .locator('app-data-grid tbody tr')
        .filter({ has: page.getByText(nombre, { exact: true }) });
      await expect(fila).toHaveCount(1, { timeout: 60_000 });
      await fila.locator('button[title="Ver concepto"]').last().click();
      const panel = page.locator('app-panel-concepto');
      await expect(panel).toContainText('Haber del sistema');
      await expect(panel).toContainText(
        nombre === 'Horas extra' ? 'Se registra en Movimientos' : 'Lo calcula el sistema',
      );
      await expect(panel.getByTestId('guardar-concepto')).toHaveCount(0);
      await page.keyboard.press('Escape');
    }

    const bono = page
      .locator('app-data-grid tbody tr')
      .filter({ has: page.getByText('Bono o haber variable', { exact: true }) });
    await expect(bono.locator('button[title="Editar"]')).toBeEnabled();
  });
});
