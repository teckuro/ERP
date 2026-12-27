import { execSync } from 'node:child_process';
import path from 'node:path';

import { expect, test } from '@playwright/test';

import {
  DECLARACIONES_E2E_TIMEOUT_MS,
  esperarDeclaracion,
  leerNominaPeriodoIdFixture,
  loginYAbrirDeclaracion,
  personasDeclaradas,
} from './helpers/declaraciones-e2e';
import { nominasAdminGeneradorCredentialsReady } from './helpers/nominas-admin-generador-e2e';

const FIXTURE_SCRIPT = path.resolve(process.cwd(), 'scripts', 'liquidaciones-e2e-fixture-estado.mjs');
const CHAIN_SCRIPT = path.resolve(process.cwd(), 'scripts', 'seed-lre-export-chain.mjs');

test.describe('Libro de remuneraciones del mes', () => {
  test.skip(
    !nominasAdminGeneradorCredentialsReady(),
    'Requiere E2E_SUPABASE_AUTH_EMAIL y E2E_SUPABASE_AUTH_PASSWORD.',
  );
  test.describe.configure({ mode: 'serial', timeout: DECLARACIONES_E2E_TIMEOUT_MS });

  test.beforeAll(() => {
    execSync(`node "${FIXTURE_SCRIPT}" prepare`, { stdio: 'inherit' });
    execSync(`node "${CHAIN_SCRIPT}" verify`, { stdio: 'inherit' });
  });

  test.afterAll(() => {
    execSync(`node "${FIXTURE_SCRIPT}" restore`, { stdio: 'inherit' });
  });

  test('LRE-E2E-01: muestra a cada persona con los códigos del Libro', async ({ page }) => {
    await loginYAbrirDeclaracion(page, 'lre', leerNominaPeriodoIdFixture());
    test.skip(!(await esperarDeclaracion(page)), 'El mes no tiene liquidaciones que declarar.');

    await personasDeclaradas(page).first().click();
    await expect(page.locator('app-panel-declaracion')).toContainText('2101');
  });
});
