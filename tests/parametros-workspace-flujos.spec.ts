import { test, expect } from '@playwright/test';

import { isE2eParametrosPersistenciaEnabled } from './helpers/e2e-env';
import {
  E2E_PARAMETROS_PERIODO,
  abrirParametros,
  aplicarCargaOficialE2e,
  confirmarDatosEmpresa,
  elegirPestanaParametros,
} from './helpers/parametros-workspace-e2e';

const describeFlujos = isE2eParametrosPersistenciaEnabled() ? test.describe : test.describe.skip;

const UF_OFICIAL = 38_100;
const UF_CORREGIDA = 38_150;

/**
 * Recorrido con base: llega la carga oficial, la empresa confirma, la carga cambia y se actualiza.
 * Periodo aislado: E2E_PARAMETROS_PERIODO (por defecto 2026-06).
 */
describeFlujos('parametros: confirmar y actualizar el mes (BD)', () => {
  test.describe.configure({ timeout: 300_000 });

  test('confirma los datos de la empresa y toma los oficiales nuevos', async ({ page }) => {
    // En celular el aviso del mes queda siempre a la vista, sin abrir la campana.
    await page.setViewportSize({ width: 390, height: 844 });

    aplicarCargaOficialE2e(E2E_PARAMETROS_PERIODO, UF_OFICIAL);
    await abrirParametros(page);
    await confirmarDatosEmpresa(page);

    aplicarCargaOficialE2e(E2E_PARAMETROS_PERIODO, UF_CORREGIDA);
    await abrirParametros(page);
    await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
    await expect(page.getByText('Datos oficiales actualizados')).toBeVisible({ timeout: 45_000 });

    await elegirPestanaParametros(page, 'indicadores');
    await expect(page.getByText(/38\.150/).first()).toBeVisible();
  });
});
