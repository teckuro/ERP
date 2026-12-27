import { expect, type Locator, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

import { loginNominasAdmin } from './nominas-admin-generador-e2e';

export const DECLARACIONES_E2E_TIMEOUT_MS = 120_000;

const SNAPSHOT_PATH = path.resolve(process.cwd(), '.cursor', 'e2e-liq-estado-restore.json');

export function leerNominaPeriodoIdFixture(): string | null {
  if (!fs.existsSync(SNAPSHOT_PATH)) return null;
  try {
    const snapshot = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf8')) as {
      nominaPeriodoId?: string;
    };
    return snapshot.nominaPeriodoId ?? null;
  } catch {
    return null;
  }
}

/** Entra por la ruta antigua a propósito: debe llevar a la pestaña correcta. */
export async function loginYAbrirDeclaracion(
  page: Page,
  tipo: 'previred' | 'lre',
  nominaPeriodoId: string | null = null,
): Promise<void> {
  page.setDefaultTimeout(DECLARACIONES_E2E_TIMEOUT_MS);
  page.setDefaultNavigationTimeout(DECLARACIONES_E2E_TIMEOUT_MS);
  await loginNominasAdmin(page);
  const consulta = nominaPeriodoId ? `?nominaPeriodoId=${encodeURIComponent(nominaPeriodoId)}` : '';
  await page.goto(`/remuneraciones/${tipo}${consulta}`);
  await expect(page).toHaveURL(new RegExp(`/remuneraciones/declaraciones\\?.*pestana=${tipo}`));
}

export function personasDeclaradas(page: Page): Locator {
  return page.getByTestId('ver-declaracion');
}

/** `false` si el mes no tiene una nómina con liquidaciones que declarar. */
export async function esperarDeclaracion(page: Page): Promise<boolean> {
  const personas = personasDeclaradas(page).first();
  const vacio = page.locator('app-tabla-declaraciones app-estado-vacio');
  await expect(personas.or(vacio).first()).toBeVisible({ timeout: DECLARACIONES_E2E_TIMEOUT_MS });
  return personas.isVisible();
}
