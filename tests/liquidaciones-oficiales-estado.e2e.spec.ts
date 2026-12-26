import { expect, test } from '@playwright/test';

import {
  LIQUIDACIONES_E2E_TIMEOUT_MS,
  loginYAbrirLiquidaciones,
} from './helpers/liquidaciones-oficiales-e2e';

test.describe('Liquidaciones oficiales — estado revisión', () => {
  test.setTimeout(LIQUIDACIONES_E2E_TIMEOUT_MS);

  test('muestra las pestañas y abre el detalle sin registrar una emisión', async ({ page }) => {
    try {
      await loginYAbrirLiquidaciones(page);
    } catch (error) {
      if (error instanceof Error && error.message === 'SKIP_NO_NOMINAS_LIQUIDACIONES') {
        test.skip(true, 'Sin nóminas con liquidaciones en el entorno E2E');
      }
      throw error;
    }

    for (const pestana of ['Todas', 'Por pagar', 'Pagadas']) {
      await expect(page.getByRole('button', { name: new RegExp(`^${pestana}`) })).toBeVisible();
    }
    await page.getByTestId('ver-liquidacion').first().click();
    await expect(page.getByText('Líquido a pagar')).toBeVisible();
  });
});
