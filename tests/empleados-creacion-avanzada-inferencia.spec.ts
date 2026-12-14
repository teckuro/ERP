import { test, expect } from '@playwright/test';

import './helpers/e2e-env';
import {
  abrirVistaListado,
  applyRutContainsFilter,
  openEmpleadosListado,
  selectWizardStepByIndex,
  waitAdvancedFormReady,
} from './helpers/empleados-borrador-e2e';
import { QA_DISPLAY_RUT } from './helpers/empleados-qa-fixtures';

/** Solo lectura, con las fichas fijas de `npm run seed:empleados:auditoria`. */
test.describe('empleados — fichas de auditoría (lectura UI)', () => {
  test.describe.configure({ timeout: 90_000 });

  test('F3/F4: el borrador U3 se ve en la grilla y se retoma', async ({ page }) => {
    await openEmpleadosListado(page);
    await abrirVistaListado(page, 'alta');
    await applyRutContainsFilter(page, QA_DISPLAY_RUT.U3);
    const fila = page.locator('tbody tr').filter({ hasText: QA_DISPLAY_RUT.U3 });
    await expect(fila, 'Falta la ficha U3: corra npm run seed:empleados:auditoria.').toHaveCount(1);
    await expect(fila).toContainText('Borrador');

    await fila.getByTestId('abrir-ficha-nombre').click();
    await expect(page).toHaveURL(/\/empleados\/nuevo.*idPersona=\d+/);
    await waitAdvancedFormReady(page);
    // El borrador se retoma en el paso donde quedó.
    await selectWizardStepByIndex(page, 0);
    await expect(page.locator('#empleado-nombres')).not.toHaveValue('');
  });
});
