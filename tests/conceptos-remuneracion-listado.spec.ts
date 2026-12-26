import { test, expect } from '@playwright/test';

test('conceptos: carga el listado con sus tres pestañas', async ({ page }) => {
  await page.goto('/remuneraciones/conceptos');
  await page.waitForLoadState('networkidle');

  await expect(page.getByTestId('vista-haber')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('vista-descuento')).toBeVisible();
  await expect(page.getByTestId('vista-aporte')).toBeVisible();

  const vacio = page.getByText('Aún no hay conceptos de este tipo', { exact: true });
  const columna = page.getByRole('columnheader', { name: 'Código del libro' });
  await expect(vacio.or(columna).first()).toBeVisible({ timeout: 20_000 });
});
