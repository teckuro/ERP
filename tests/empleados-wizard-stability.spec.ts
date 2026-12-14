import { test, expect } from '@playwright/test';

import './helpers/e2e-env';
import {
  gotoAltaAvanzada,
  selectWizardStepByIndex,
  waitAdvancedFormReady,
} from './helpers/empleados-borrador-e2e';

async function stepActionsMetrics(page: import('@playwright/test').Page) {
  const actions = page.locator('.advanced-step-actions');
  await expect(actions).toBeVisible();
  const box = await actions.boundingBox();
  expect(box).toBeTruthy();
  return box!;
}

/** Offset vertical de la barra de acciones respecto al bloque de contenido del wizard (estable entre pasos). */
async function stepActionsOffsetFromWizardContentTop(page: import('@playwright/test').Page) {
  return await page.evaluate(() => {
    const content = document.querySelector<HTMLElement>('.advanced-wizard-content');
    const actions = document.querySelector<HTMLElement>('.advanced-step-actions');
    if (!content || !actions) return null;
    const cr = content.getBoundingClientRect();
    const ar = actions.getBoundingClientRect();
    return ar.top - cr.top;
  });
}

async function contentMetrics(page: import('@playwright/test').Page) {
  const content = page.locator('.advanced-wizard-content');
  await expect(content).toBeVisible();
  const box = await content.boundingBox();
  expect(box).toBeTruthy();
  return box!;
}

async function assertScrolledToUsefulStart(page: import('@playwright/test').Page) {
  const header = page.locator('.advanced-step-header');
  const box = await header.boundingBox();
  expect(box).toBeTruthy();
  // El bloque del paso (título + acciones) debe quedar cerca del borde superior del viewport.
  expect(box!.y).toBeLessThan(200);
}

test('empleados - wizard avanzado sin saltos (acciones del paso / scroll)', async ({ page }) => {
  test.setTimeout(90_000);
  await gotoAltaAvanzada(page);
  await waitAdvancedFormReady(page);

  // El paso 9 es la referencia; se recorre hacia atrás y se vuelve a él.
  await selectWizardStepByIndex(page, 8);
  await expect(page.locator('.advanced-step-kicker')).toContainText('Paso 9 de');
  await stepActionsMetrics(page);
  const baseActions = await stepActionsOffsetFromWizardContentTop(page);
  expect(baseActions).not.toBeNull();
  const baseContent = await contentMetrics(page);

  for (const paso of [7, 6, 5, 4, 3, 2, 1, 0, 8]) {
    await selectWizardStepByIndex(page, paso);
    await expect(page.locator('.advanced-step-kicker')).toContainText(`Paso ${paso + 1} de`);
    await stepActionsMetrics(page);
    const actions = await stepActionsOffsetFromWizardContentTop(page);
    const content = await contentMetrics(page);

    expect(Math.abs(actions! - baseActions!)).toBeLessThanOrEqual(8);
    expect(Math.abs(content.x - baseContent.x)).toBeLessThanOrEqual(6);
    expect(Math.abs(content.width - baseContent.width)).toBeLessThanOrEqual(10);
    await assertScrolledToUsefulStart(page);
  }
});
