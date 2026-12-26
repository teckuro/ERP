import { expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

import { loginNominasAdmin } from './nominas-admin-generador-e2e';

export const LIQUIDACIONES_E2E_TIMEOUT_MS = 120_000;

const SNAPSHOT_PATH = path.resolve(process.cwd(), '.cursor', 'e2e-liq-estado-restore.json');

function leerNominaPeriodoIdFixture(): string | null {
  if (!fs.existsSync(SNAPSHOT_PATH)) return null;
  try {
    const snapshot = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf8')) as { nominaPeriodoId?: string };
    return snapshot.nominaPeriodoId ?? null;
  } catch {
    return null;
  }
}

export async function loginYAbrirLiquidaciones(page: Page): Promise<void> {
  page.setDefaultTimeout(LIQUIDACIONES_E2E_TIMEOUT_MS);
  page.setDefaultNavigationTimeout(LIQUIDACIONES_E2E_TIMEOUT_MS);
  await loginNominasAdmin(page);

  const nominaPeriodoId = leerNominaPeriodoIdFixture();
  await page.goto(
    nominaPeriodoId
      ? `/remuneraciones/liquidaciones?nominaPeriodoId=${encodeURIComponent(nominaPeriodoId)}`
      : '/remuneraciones/liquidaciones',
  );
  await esperarLiquidaciones(page);
}

/** La pantalla abre sola la nómina del mes o la más reciente que tenga liquidaciones. */
export async function esperarLiquidaciones(page: Page): Promise<void> {
  const primera = page.getByTestId('ver-liquidacion').first();
  const vacio = page.getByText('Todavía no hay liquidaciones');
  await expect(primera.or(vacio).first()).toBeVisible({ timeout: LIQUIDACIONES_E2E_TIMEOUT_MS });
  if (await vacio.isVisible()) throw new Error('SKIP_NO_NOMINAS_LIQUIDACIONES');
}
