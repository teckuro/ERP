import { test, expect } from '@playwright/test';

import './helpers/e2e-env';
import {
  accionPrincipal,
  gotoAltaAvanzada,
  openEmpleadosListado,
  pasosDelMapa,
  waitAdvancedFormReady,
} from './helpers/empleados-borrador-e2e';

test.describe('empleados — alta solo avanzada (producto)', () => {
  test.describe.configure({ timeout: 90_000 });

  test('el enlace antiguo modo=basico abre el asistente completo', async ({ page }) => {
    await gotoAltaAvanzada(page, 'modo=basico');
    await waitAdvancedFormReady(page);

    await expect(pasosDelMapa(page)).toHaveCount(10);
    await page.locator('#empleado-nombres').fill('Test');
    await expect(accionPrincipal(page)).toContainText('Guardar borrador');
  });

  test('listado: Crear empleado abre el asistente sin menú de modos', async ({ page }) => {
    await openEmpleadosListado(page);
    await page.getByRole('button', { name: 'Crear empleado' }).click();

    await expect(page).toHaveURL(/\/empleados\/nuevo/);
    await waitAdvancedFormReady(page);
  });
});
