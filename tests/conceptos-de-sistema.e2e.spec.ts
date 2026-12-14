import { expect, test } from '@playwright/test';

import { ensureLoggedIn } from './helpers/e2e-auth';
import { nominasAdminGeneradorCredentialsReady } from './helpers/nominas-admin-generador-e2e';

/** CONC-SIS-01: solo lectura, no guarda ni elimina nada. */
test.describe('Conceptos de sistema', () => {
  test.skip(
    !nominasAdminGeneradorCredentialsReady(),
    'Requiere E2E_SUPABASE_AUTH_EMAIL y E2E_SUPABASE_AUTH_PASSWORD.',
  );

  test('los tres conceptos base no se editan y «Horas extra» admite carga manual', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
    await ensureLoggedIn(page);
    await page.goto('/remuneraciones/conceptos');

    for (const nombre of ['Sueldo base', 'Horas extra', 'Gratificación']) {
      const fila = page
        .locator('app-data-grid tbody tr')
        .filter({ has: page.getByText(nombre, { exact: true }) });
      await expect(fila).toHaveCount(1, { timeout: 60_000 });
      await expect(fila.locator('.hd-chip--sistema')).toBeVisible();
      await expect(fila.locator('button[title^="Edición bloqueada"]')).toBeDisabled();
      await expect(
        fila.locator(nombre === 'Horas extra' ? '.hd-chip--si' : '.hd-chip--no'),
      ).toHaveCount(1);
    }

    const bono = page
      .locator('app-data-grid tbody tr')
      .filter({ has: page.getByText('Bono o haber variable', { exact: true }) });
    await expect(bono.locator('button[title="Editar concepto"]')).toBeEnabled();
  });
});
