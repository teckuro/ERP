import { test, expect } from '@playwright/test';

import './helpers/e2e-env';
import {
  accionPrincipal,
  gotoAltaAvanzada,
  waitAdvancedFormReady,
} from './helpers/empleados-borrador-e2e';

/** UI sin guardar. Los que escriben están en `tests/empleados-borrador-persistencia.spec.ts`. */
test.describe('empleados — borrador (UI, sin persistencia)', () => {
  test.describe.configure({ timeout: 90_000 });

  test('continuación: idPersona inexistente muestra error claro', async ({ page }) => {
    await gotoAltaAvanzada(page, 'idPersona=999999999');

    await expect(
      page.getByText('No se encontró la ficha indicada para continuar el alta.').first(),
    ).toBeVisible({ timeout: 30_000 });
  });

  test('RUT inválido al guardar borrador muestra el motivo y no guarda', async ({ page }) => {
    await gotoAltaAvanzada(page);
    await waitAdvancedFormReady(page);

    await page.locator('#empleado-rut').fill('11.111.111-0');
    await accionPrincipal(page).click();

    const dialogo = page.getByRole('dialog', { name: 'No se puede guardar el borrador' });
    await expect(dialogo).toContainText('RUT');
    await expect(page).not.toHaveURL(/idPersona=/);
  });

  test('pantalla mediana: sin desborde horizontal', async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 800 });
    await gotoAltaAvanzada(page);
    await waitAdvancedFormReady(page);

    const desborde = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(desborde).toBeLessThanOrEqual(2);
    await page.locator('#empleado-nombres').fill('Test');
    await expect(accionPrincipal(page)).toBeVisible();
  });
});
