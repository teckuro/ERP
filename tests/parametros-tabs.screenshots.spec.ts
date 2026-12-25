import { test } from '@playwright/test';

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import {
  PESTANAS_PARAMETROS,
  abrirParametros,
  elegirPestanaParametros,
} from './helpers/parametros-workspace-e2e';

/**
 * Genera imágenes (PNG) de cada pestaña de la pantalla /parametros.
 * Guarda en: docs/codex/assets/parametros-tabs/ (o carpeta indicada por env).
 */
test('parametros: capturas por pestaña', async ({ page }) => {
  const outSubdir = process.env.PARAMETROS_TABS_SCREENSHOT_DIR?.trim() || 'parametros-tabs';
  const outDir = join(process.cwd(), 'docs', 'codex', 'assets', outSubdir);
  mkdirSync(outDir, { recursive: true });

  await abrirParametros(page);
  for (const [i, pestana] of PESTANAS_PARAMETROS.entries()) {
    await elegirPestanaParametros(page, pestana);
    await page.screenshot({
      path: join(outDir, `${String(i + 1).padStart(2, '0')}-${pestana}.png`),
      fullPage: true,
    });
  }
});
