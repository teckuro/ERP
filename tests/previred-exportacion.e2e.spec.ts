import { expect, test } from '@playwright/test';

import {
  DECLARACIONES_E2E_TIMEOUT_MS,
  esperarDeclaracion,
  loginYAbrirDeclaracion,
  personasDeclaradas,
} from './helpers/declaraciones-e2e';
import { nominasAdminGeneradorCredentialsReady } from './helpers/nominas-admin-generador-e2e';

test.describe('Previred: planilla del mes', () => {
  test.skip(
    !nominasAdminGeneradorCredentialsReady(),
    'Requiere E2E_SUPABASE_AUTH_EMAIL y E2E_SUPABASE_AUTH_PASSWORD.',
  );
  test.describe.configure({ mode: 'serial', timeout: DECLARACIONES_E2E_TIMEOUT_MS });

  test('PREVIRED-E2E-01: muestra a cada persona con lo que se le cotiza', async ({ page }) => {
    await loginYAbrirDeclaracion(page, 'previred');
    test.skip(!(await esperarDeclaracion(page)), 'El mes no tiene liquidaciones que declarar.');

    await personasDeclaradas(page).first().click();
    await expect(page.locator('app-panel-declaracion')).toContainText('AFP');
  });
});
