import { test, expect } from '@playwright/test';

import { isE2eEmpleadosBorradorEnabled } from './helpers/e2e-env';
import {
  abrirVistaListado,
  accionPrincipal,
  applyRutContainsFilter,
  clickWizardSiguiente,
  expectFinalizarAltaExito,
  fillPaso0BorradorMinimo,
  fillWizardDependienteCompleto,
  finalizarAlta,
  gotoAltaAvanzada,
  guardarBorrador,
  leerPersonasE2e,
  limpiarPersonasE2e,
  openEmpleadosListado,
  pickSearchSelectOption,
  selectWizardStepByIndex,
  uniqueFormattedRut,
  waitAdvancedFormReady,
} from './helpers/empleados-borrador-e2e';

const habilitado = isE2eEmpleadosBorradorEnabled();
const MOTIVO_OMITIDO = 'Escribe en staging: defina E2E_EMPLEADOS_BORRADOR=1.';
test.describe('empleados — borrador persistencia (Supabase)', () => {
  test.skip(!habilitado, MOTIVO_OMITIDO);
  test.describe.configure({ mode: 'serial', timeout: 180_000 });

  test.beforeAll(limpiarPersonasE2e);
  test.afterAll(limpiarPersonasE2e);
  const rut = uniqueFormattedRut();
  let personaId = 0;

  test('guardar borrador dos veces seguidas actualiza la misma ficha', async ({ page }) => {
    await gotoAltaAvanzada(page);
    await waitAdvancedFormReady(page);
    await fillPaso0BorradorMinimo(page, rut, 'Test Borrador Serial', 'Persistencia');
    personaId = await guardarBorrador(page);

    // Sin recargar: al guardar cambia la URL y el botón principal debe seguir en la cabecera.
    await page.locator('#empleado-nombres').fill('Test Borrador Actualizado');
    expect(await guardarBorrador(page, 'Borrador actualizado')).toBe(personaId);

    const personas = await leerPersonasE2e();
    expect(personas).toHaveLength(1);
    expect(personas[0]).toMatchObject({
      id_persona: personaId,
      nombres: 'Test Borrador Actualizado',
      estado: 'BORRADOR',
    });
  });

  test('el listado permite continuar el borrador', async ({ page }) => {
    await openEmpleadosListado(page);
    await abrirVistaListado(page, 'alta');
    await applyRutContainsFilter(page, rut);

    const fila = page.locator('tbody tr').filter({ hasText: rut });
    await expect(fila).toHaveCount(1);
    await fila.getByTestId('abrir-ficha-nombre').click();

    await expect(page).toHaveURL(new RegExp(`/empleados/nuevo.*idPersona=${personaId}`));
    await waitAdvancedFormReady(page);
    await expect(page.locator('#empleado-nombres')).toHaveValue('Test Borrador Actualizado');
  });

  test('un segundo alta con el mismo RUT se rechaza', async ({ page }) => {
    await gotoAltaAvanzada(page);
    await waitAdvancedFormReady(page);
    await fillPaso0BorradorMinimo(page, rut, 'Segunda', 'Intento');
    await accionPrincipal(page).click();

    await expect(page.getByRole('dialog', { name: 'Ficha ya registrada' })).toBeVisible({
      timeout: 45_000,
    });
    expect(await leerPersonasE2e()).toHaveLength(1);
  });

  test('finalizar el alta desde el borrador activa al trabajador', async ({ page }) => {
    await gotoAltaAvanzada(page, `idPersona=${personaId}`);
    await waitAdvancedFormReady(page);
    await expect(page.locator('#empleado-nombres')).toHaveValue('Test Borrador Actualizado');
    await fillWizardDependienteCompleto(page);
    await finalizarAlta(page);
    await expectFinalizarAltaExito(page);

    const [persona] = await leerPersonasE2e();
    expect(persona).toMatchObject({
      id_persona: personaId,
      estado: 'ACTIVO',
      estado_ficha: 'VALIDO',
      apto_para_remuneraciones: true,
    });
  });
});

test.describe('empleados — paso APVI según la previsión (UI, sin persistencia)', () => {
  test.describe.configure({ timeout: 90_000 });

  const casos = [
    { nombre: 'AFP sin APVI', regimen: /^AFP/i, apv: false, destino: '#empleado-banco' },
    { nombre: 'AFP con APVI', regimen: /^AFP/i, apv: true, destino: '#empleado-institucion-apv' },
    { nombre: 'IPS', regimen: /IPS/i, apv: false, destino: '#empleado-banco' },
  ];

  for (const { nombre, regimen, apv, destino } of casos) {
    test(`${nombre}: Siguiente lleva a ${destino}`, async ({ page }) => {
      await gotoAltaAvanzada(page);
      await waitAdvancedFormReady(page);
      await selectWizardStepByIndex(page, 5);
      await pickSearchSelectOption(page, 'empleado-tipo-regimen-previsional', regimen);
      if (apv) await page.locator('#empleado-tiene-apv').check({ force: true });
      await clickWizardSiguiente(page);
      await page.getByRole('button', { name: 'Continuar con pendiente' }).click();
      await expect(page.locator(destino).first()).toBeVisible();
    });
  }
});
