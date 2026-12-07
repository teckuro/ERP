import { execSync } from 'node:child_process';
import path from 'node:path';

import { expect, test } from '@playwright/test';

import {
  abrirPrimeraNominaExportableLre,
  esperarBorradorLre,
  loginYAbrirLre,
  LRE_E2E_TIMEOUT_MS,
} from './helpers/lre-exportacion-e2e';
import { nominasAdminGeneradorCredentialsReady } from './helpers/nominas-admin-generador-e2e';

const FIXTURE_SCRIPT = path.resolve(process.cwd(), 'scripts', 'liquidaciones-e2e-fixture-estado.mjs');
const CHAIN_SCRIPT = path.resolve(process.cwd(), 'scripts', 'seed-lre-export-chain.mjs');

test.describe('LRE — exportación borrador CSV', () => {
  test.skip(
    !nominasAdminGeneradorCredentialsReady(),
    'Requiere E2E_SUPABASE_AUTH_EMAIL y E2E_SUPABASE_AUTH_PASSWORD.',
  );
  test.describe.configure({ mode: 'serial', timeout: LRE_E2E_TIMEOUT_MS });

  test.beforeAll(() => {
    execSync(`node "${FIXTURE_SCRIPT}" prepare`, { stdio: 'inherit' });
    execSync(`node "${CHAIN_SCRIPT}" verify`, { stdio: 'inherit' });
  });

  test.afterAll(() => {
    execSync(`node "${FIXTURE_SCRIPT}" restore`, { stdio: 'inherit' });
  });

  test('LRE-E2E-01: muestra borrador con líneas y códigos LRE oficiales', async ({ page }) => {
    await loginYAbrirLre(page);
    const estado = await esperarBorradorLre(page);

    if (estado === 'sin_nominas') {
      test.skip(true, 'Requiere nómina liquidada o cerrada con liquidación oficial.');
      return;
    }

    if (estado === 'vacio') {
      await abrirPrimeraNominaExportableLre(page);
    }

    const libro = page.locator('.lre-libro-grid');
    await expect(libro).toBeVisible();
    const filas = libro.locator('tr.data-grid-row');
    if ((await filas.count()) === 0) {
      test.skip(true, 'Liquidación sin trabajadores. Regenere liquidaciones.');
      return;
    }

    // El aviso de observaciones se abre solo al entrar si hay pendientes.
    const aviso = page.getByRole('button', { name: 'Cerrar' });
    if (await aviso.isVisible().catch(() => false)) await aviso.click();

    await libro.locator('.lre-libro-grid__worker').first().click();
    await expect(page.locator('.sal-ext-detalle')).toContainText('2101');
  });
});
