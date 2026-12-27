import { expect, test, type Page } from '@playwright/test';

import {
  consultaCredentialsReady,
  expectAccesoDenegado,
  loginConsulta,
} from './helpers/sec-guards-e2e';

/** Responde por la base el perfil vigente, sin tocar staging. Solo cambia lo que ve la pantalla. */
async function simularPerfil(page: Page, perfiles: object[], status = 200): Promise<void> {
  await page.route('**/rest/v1/rpc/obtener_perfil_acceso_actual', (route) =>
    route.fulfill({ status, json: perfiles }),
  );
}

test.describe('SEC-04 / SEC-11 — guards perfil consulta', () => {
  test.skip(!consultaCredentialsReady(), 'Requiere fixture consulta (npm run fixture:sec:consulta).');

  test.beforeEach(async ({ page }) => {
    await loginConsulta(page);
  });

  test('ve los módulos, sin Administrador ni acciones de escritura', async ({ page }) => {
    await page.goto('/remuneraciones/conceptos');
    const sidebar = page.locator('.erp-sidebar');
    await expect(sidebar.getByRole('link', { name: 'Empleados' })).toBeVisible();
    await expect(sidebar.getByRole('link', { name: 'Administrador' })).toHaveCount(0);
    await expect(page.getByTestId('cabecera-entorno')).toContainText('solo consulta');
    await expect(page.locator('app-data-grid tbody tr').first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Nuevo concepto|Crear concepto/i })).toHaveCount(0);
  });

  test('bloquea administración del sistema', async ({ page }) => {
    await expectAccesoDenegado(page, '/administracion');
  });

  test('bloquea alta de empleado', async ({ page }) => {
    await expectAccesoDenegado(page, '/empleados/nuevo');
  });

  test('un perfil sin «Ver» en un módulo no entra ni lo tiene en el menú', async ({ page }) => {
    await simularPerfil(page, [
      { rol_base: 'consulta_remuneraciones', permisos: { licencias: { ver: false, editar: false } } },
    ]);
    await expectAccesoDenegado(page, '/licencias-medicas');
    const sidebar = page.locator('.erp-sidebar');
    await expect(sidebar.getByRole('link', { name: 'Empleados' })).toBeVisible();
    await expect(sidebar.getByRole('link', { name: 'Licencias médicas' })).toHaveCount(0);
  });

  test('un perfil que ya no está vigente no entra a ningún módulo', async ({ page }) => {
    await simularPerfil(page, []);
    await expectAccesoDenegado(page, '/empleados');
    await expect(page.locator('.erp-sidebar').getByRole('link', { name: 'Empleados' })).toHaveCount(0);
  });

  test('si no se puede consultar el perfil, avisa y no concede acceso', async ({ page }) => {
    await simularPerfil(page, [], 500);
    await expectAccesoDenegado(page, '/empleados');
    await expect(page.getByRole('alert')).toContainText('Permisos no disponibles');
  });
});
