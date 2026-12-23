import { test, expect, type Page } from '@playwright/test';

import './helpers/e2e-env';
import {
  accionFinal,
  accionPrincipal,
  clickWizardSiguiente,
  fillPaso0BorradorMinimo,
  fillPaso0SinContacto,
  gotoAltaAvanzada,
  selectRelacionHonorarios,
  selectWizardResumenStep,
  selectWizardStepByIndex,
  uniqueFormattedRut,
  waitAdvancedFormReady,
} from './helpers/empleados-borrador-e2e';

async function expectBorradorRechazado(page: Page, motivo: RegExp): Promise<void> {
  await accionPrincipal(page).click();
  const dialogo = page.getByRole('dialog', { name: 'No se puede guardar el borrador' });
  await expect(dialogo).toContainText(motivo);
  await expect(page).not.toHaveURL(/idPersona=/);
}

test.describe('empleados — creación avanzada validaciones (UI, sin persistencia)', () => {
  test.describe.configure({ timeout: 90_000 });

  test.beforeEach(async ({ page }) => {
    await gotoAltaAvanzada(page);
    await waitAdvancedFormReady(page);
  });

  test('guardar borrador sin correo', async ({ page }) => {
    await fillPaso0SinContacto(page, uniqueFormattedRut());
    await expectBorradorRechazado(page, /correo/i);
  });

  test('guardar borrador con correo mal formado', async ({ page }) => {
    await fillPaso0BorradorMinimo(page, uniqueFormattedRut());
    await page.locator('#empleado-email').fill('correo-invalido');
    await expectBorradorRechazado(page, /correo/i);
  });

  test('guardar borrador con dígitos en nombres', async ({ page }) => {
    await fillPaso0BorradorMinimo(page, uniqueFormattedRut(), 'Test123 Nombre', 'Validacion');
    await expectBorradorRechazado(page, /nombre/i);
  });

  test('con la ficha vacía el último paso lleva al primer dato que falta', async ({ page }) => {
    await selectWizardResumenStep(page);
    await accionFinal(page).click();
    await expect(page.locator('#empleado-rut')).toBeVisible();
  });

  test('siguiente con paso incompleto permite revisar o continuar', async ({ page }) => {
    await clickWizardSiguiente(page);
    const dialogo = page.getByRole('dialog');
    await expect(dialogo.getByRole('button', { name: 'Revisar primer pendiente' })).toBeVisible();
    await dialogo.getByRole('button', { name: 'Continuar con pendiente' }).click();
    await expect(page.locator('#empleado-direccion')).toBeVisible();
  });

  test('cambio a honorarios quita los campos de trabajador dependiente', async ({ page }) => {
    await selectRelacionHonorarios(page);
    await expect(page.getByRole('radio', { name: /Indefinido/i })).toHaveCount(0);
    await selectWizardStepByIndex(page, 5);
    await expect(page.getByRole('radio', { name: /^AFP/i })).toHaveCount(0);
  });

  test('jornada de 44 horas avisa que supera el máximo', async ({ page }) => {
    await selectWizardStepByIndex(page, 3);
    await page.locator('#empleado-horas-semanales').fill('44');
    await page.locator('#empleado-dias-semanales').fill('5');
    await clickWizardSiguiente(page);
    await expect(
      page.getByRole('dialog', { name: 'Jornada sobre 42 horas semanales' }),
    ).toBeVisible();
  });
});
