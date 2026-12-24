import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';

import { ensureLoggedIn } from './e2e-auth';

export const E2E_PARAMETROS_PERIODO = (
  process.env.E2E_PARAMETROS_PERSISTENCIA_PERIODO ??
  process.env.E2E_PARAMETROS_PERIODO ??
  '2026-06'
).trim();

/** Pestañas de la pantalla, por el id que usa `vista-<id>` en la grilla. */
export const PESTANAS_PARAMETROS = [
  'empresa',
  'indicadores',
  'afp',
  'salud',
  'cesantia',
  'impuesto',
  'familiar',
] as const;

export type PestanaParametrosE2e = (typeof PESTANAS_PARAMETROS)[number];

/** Abre Parámetros en un mes (AAAA-MM), con sesión, y espera las pestañas. */
export async function abrirParametros(page: Page, periodo = E2E_PARAMETROS_PERIODO): Promise<void> {
  const ruta = `/parametros?periodo=${periodo}`;
  await page.goto(ruta, { waitUntil: 'domcontentloaded' });
  await ensureLoggedIn(page);
  if (!page.url().includes('/parametros')) {
    await page.goto(ruta, { waitUntil: 'domcontentloaded' });
  }
  await expect(page.getByTestId('vista-empresa')).toBeVisible({ timeout: 60_000 });
}

export async function elegirPestanaParametros(
  page: Page,
  pestana: PestanaParametrosE2e,
): Promise<void> {
  const boton = page.getByTestId(`vista-${pestana}`);
  await boton.click();
  await expect(boton).toHaveAttribute('aria-pressed', 'true');
}

/** Abre «Datos de la empresa», elige mutual y caja si faltan, y confirma el mes. */
export async function confirmarDatosEmpresa(page: Page): Promise<void> {
  await elegirPestanaParametros(page, 'empresa');
  await page.getByTestId('abrir-datos-empresa').first().click();
  for (const campo of ['#empresa-caja', '#empresa-mutual']) {
    const lista = page.locator(campo);
    if (!(await lista.inputValue())) {
      await lista.selectOption({ index: 1 });
    }
  }
  await page.getByTestId('confirmar-datos-empresa').click();
  await expect(page.getByText('Datos de la empresa confirmados')).toBeVisible({ timeout: 30_000 });
}

/** Ejecuta el seed que simula la carga oficial (script mensual simplificado). */
export function aplicarCargaOficialE2e(periodo: string, uf: number): void {
  const script = resolve(process.cwd(), 'scripts/seed-parametros-e2e-fixture.mjs');
  const res = spawnSync(
    process.execPath,
    [script, '--apply-oficial', '--periodo', periodo, '--uf', String(uf)],
    { stdio: 'inherit', env: process.env },
  );
  if (res.status !== 0) {
    throw new Error(
      'Fallo aplicar carga oficial E2E. Revise E2E_SUPABASE_SERVICE_ROLE_KEY o psql + SUPABASE_DB_URL.',
    );
  }
}
