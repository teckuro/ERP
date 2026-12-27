/**
 * F6: en el generador de nóminas, los bloques de la cabecera no se superponen
 * a 1440 px ni en móvil. Se miden posiciones reales: los specs unitarios no
 * cargan el layout y no detectan este problema.
 *
 * Solo lectura: abre una nómina existente de staging, sin ejecutar acciones.
 * Requiere `E2E_SUPABASE_AUTH_EMAIL` y `E2E_SUPABASE_AUTH_PASSWORD`.
 */
import { test, expect, type Page } from '@playwright/test';

const EMAIL = process.env['E2E_SUPABASE_AUTH_EMAIL'] ?? '';
const PASSWORD = process.env['E2E_SUPABASE_AUTH_PASSWORD'] ?? '';
const credencialesPresentes = Boolean(EMAIL) && Boolean(PASSWORD);

/** Bloques de la cabecera, en orden visual de izquierda a derecha. */
const BLOQUES = [
  '.erp-shell-header__breadcrumb',
  '.erp-shell-header__cta',
  '.erp-shell-header__panel-btn',
];

async function abrirGenerador(page: Page): Promise<void> {
  await page.goto(`/login?returnUrl=${encodeURIComponent('/remuneraciones/nominas')}`);
  await page.locator('#login-email').fill(EMAIL);
  await page.locator('#login-password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Ingresar', exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 60_000 });

  await page
    .getByRole('button', { name: /^Abrir nómina / })
    .first()
    .click({ timeout: 30_000 });
  // La miga con el período aparece al cargar la nómina: es el caso con más texto.
  await expect(
    page.locator('.erp-shell-header__crumb', { hasText: /^Nómina .+ \d{4}$/ }),
  ).toBeVisible({ timeout: 30_000 });
}

/**
 * Bloques vecinos que se pisan y bloques que se salen de la cabecera. Mide cajas
 * y no texto: en móvil el nombre del botón principal está oculto a la vista.
 */
async function buscarSuperposiciones(page: Page): Promise<string[]> {
  return page.locator('.erp-shell-header').evaluate((cabecera, selectores) => {
    const limite = cabecera.getBoundingClientRect();
    const visibles = selectores
      .map((selector) => ({ selector, elemento: cabecera.querySelector<HTMLElement>(selector) }))
      .filter(({ elemento }) => !!elemento && elemento.offsetWidth > 0)
      .map(({ selector, elemento }) => {
        const caja = elemento!.getBoundingClientRect();
        return { selector, izquierda: caja.left, derecha: caja.right };
      });

    const problemas: string[] = [];
    visibles.forEach((bloque, i) => {
      if (bloque.izquierda < limite.left - 1 || bloque.derecha > limite.right + 1) {
        problemas.push(`${bloque.selector} se sale de la cabecera`);
      }
      const siguiente = visibles[i + 1];
      if (siguiente && bloque.derecha > siguiente.izquierda + 1) {
        problemas.push(`${bloque.selector} pisa ${siguiente.selector}`);
      }
    });
    return problemas;
  }, BLOQUES);
}

test.describe('Cabecera del generador sin superposiciones (F6)', () => {
  test.skip(
    !credencialesPresentes,
    'Requiere E2E_SUPABASE_AUTH_EMAIL y E2E_SUPABASE_AUTH_PASSWORD de staging.',
  );
  test.describe.configure({ timeout: 120_000 });

  test('a 1440 px y en móvil (375 px)', async ({ page }) => {
    await abrirGenerador(page);
    const titulo = page.locator('h1.erp-shell-header__title');
    const rutaActual = page.locator('.erp-shell-header__breadcrumb');

    await test.step('1440 px: ruta y título visibles, sin pisarse', async () => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await expect(titulo).toBeVisible();
      await expect(rutaActual).toBeVisible();
      await expect.poll(() => buscarSuperposiciones(page)).toEqual([]);
      // El título es el último nivel de la ruta y aparece una sola vez.
      await expect(rutaActual.locator('h1')).toHaveCount(1);
    });

    await test.step('375 px: título y nivel anterior visibles, sin scroll horizontal', async () => {
      await page.setViewportSize({ width: 375, height: 812 });
      // El menú queda como franja de íconos y su botón del borde sigue a mano.
      await expect(page.getByRole('button', { name: 'Expandir menú lateral' })).toBeVisible();
      await expect(titulo).toBeVisible();
      await expect(page.locator('.erp-shell-header__crumb-item--parent')).toBeVisible();
      await expect.poll(() => buscarSuperposiciones(page)).toEqual([]);
      const desborde = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(desborde).toBeLessThanOrEqual(0);
    });
  });
});
