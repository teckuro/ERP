import { test, expect } from '@playwright/test';

import { isE2eEmpleadosBorradorEnabled } from './helpers/e2e-env';
import {
  expectFinalizarAltaExito,
  fillPaso0BorradorMinimo,
  fillWizardHonorariosMinimo,
  finalizarAlta,
  gotoAltaAvanzada,
  guardarBorrador,
  leerPersonasE2e,
  limpiarPersonasE2e,
  uniqueFormattedRut,
  waitAdvancedFormReady,
} from './helpers/empleados-borrador-e2e';

const habilitado = isE2eEmpleadosBorradorEnabled();
const MOTIVO_OMITIDO = 'Escribe en staging: defina E2E_EMPLEADOS_BORRADOR=1.';
test.describe('empleados — creación avanzada honorarios (persistencia)', () => {
  test.skip(!habilitado, MOTIVO_OMITIDO);
  test.describe.configure({ mode: 'serial', timeout: 180_000 });

  test.beforeAll(limpiarPersonasE2e);
  test.afterAll(limpiarPersonasE2e);
  test('F10: finalizar honorarios desde borrador, sin recargar', async ({ page }) => {
    await gotoAltaAvanzada(page);
    await waitAdvancedFormReady(page);
    await fillPaso0BorradorMinimo(page, uniqueFormattedRut(), 'Test Honorarios', 'Persistencia');
    const personaId = await guardarBorrador(page);

    await fillWizardHonorariosMinimo(page);
    await finalizarAlta(page);
    await expectFinalizarAltaExito(page);

    const [persona] = await leerPersonasE2e();
    expect(persona).toMatchObject({ id_persona: personaId, estado: 'ACTIVO' });
  });
});
