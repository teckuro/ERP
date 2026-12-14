import { test, expect } from '@playwright/test';

import { createSupabaseScriptClient } from '../scripts/lib/empleados-cleanup.mjs';
import { isE2eEmpleadosBorradorEnabled } from './helpers/e2e-env';
import {
  accionPrincipal,
  expectFinalizarAltaExito,
  fillPaso0BorradorMinimo,
  fillWizardDependienteCompleto,
  finalizarAlta,
  gotoAltaAvanzada,
  leerPersonasE2e,
  limpiarPersonasE2e,
  pickSearchSelectOption,
  selectWizardResumenStep,
  selectWizardStepByIndex,
  uniqueFormattedRut,
  waitAdvancedFormReady,
} from './helpers/empleados-borrador-e2e';

const habilitado = isE2eEmpleadosBorradorEnabled();
const MOTIVO_OMITIDO = 'Escribe en staging: defina E2E_EMPLEADOS_BORRADOR=1.';
test.describe('empleados — creación avanzada flujos (persistencia)', () => {
  test.skip(!habilitado, MOTIVO_OMITIDO);
  test.describe.configure({ mode: 'serial', timeout: 180_000 });

  test.beforeAll(limpiarPersonasE2e);
  test.afterAll(limpiarPersonasE2e);
  test('sin previsión no se puede finalizar', async ({ page }) => {
    await gotoAltaAvanzada(page);
    await waitAdvancedFormReady(page);
    await fillPaso0BorradorMinimo(page, uniqueFormattedRut(), 'Test Flujo', 'Sinprevision');
    await fillWizardDependienteCompleto(page);
    await selectWizardStepByIndex(page, 5);
    await pickSearchSelectOption(page, 'empleado-tipo-regimen-previsional', /Sin previs/i);
    await selectWizardResumenStep(page);
    await accionPrincipal(page).click();

    await expect(
      page.getByRole('dialog', { name: 'La ficha no está lista para finalizar' }),
    ).toBeVisible();
    expect(await leerPersonasE2e()).toHaveLength(0);
  });

  test('EMP-ALTA-01: el alta que falla se deshace y se puede reintentar', async ({ page }) => {
    await gotoAltaAvanzada(page);
    await waitAdvancedFormReady(page);
    await fillPaso0BorradorMinimo(page, uniqueFormattedRut(), 'Test Flujo', 'Reintento');
    await fillWizardDependienteCompleto(page);

    let fallas = 0;
    await page.route('**/rest/v1/prevision*', async (ruta) => {
      if (ruta.request().method() !== 'POST') return ruta.continue();
      fallas += 1;
      return ruta.fulfill({
        status: 500,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ code: 'XX000', message: 'falla simulada' }),
      });
    });
    await finalizarAlta(page);
    const error = page.getByRole('dialog', { name: 'No fue posible registrar el empleado' });
    await expect(error).toBeVisible({ timeout: 45_000 });
    await expect(error).not.toContainText('ficha incompleta');
    expect(fallas).toBe(1);
    expect(await leerPersonasE2e()).toHaveLength(0);

    await page.unroute('**/rest/v1/prevision*');
    await error.getByRole('button', { name: 'Aceptar' }).click();
    await finalizarAlta(page);
    await expectFinalizarAltaExito(page);
    const [persona] = await leerPersonasE2e();
    expect(persona).toMatchObject({ estado: 'ACTIVO', apto_para_remuneraciones: true });
  });

  test('EMP-ALTA-01: un trabajador activo no se borra desde la app', async () => {
    const [persona] = await leerPersonasE2e();
    const supabase = await createSupabaseScriptClient();

    for (const tabla of ['contrato', 'persona']) {
      const { data } = await supabase
        .from(tabla)
        .delete()
        .eq('id_persona', persona.id_persona)
        .select('id_persona');
      expect(data ?? []).toHaveLength(0);
    }
    expect(await leerPersonasE2e()).toHaveLength(1);
  });
});
