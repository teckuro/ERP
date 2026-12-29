#!/usr/bin/env node
/**
 * Capturas de pantallas en PC, tableta y celular, para revisar un cambio visual.
 *
 *   ERP_CAPTURAS_URL=<dirección> node scripts/capturas.mjs /empleados /pagos
 *
 * ERP_CHROMIUM indica otro navegador si falta el de Playwright (en la nube: /opt/pw-browsers/chromium).
 * Sin ERP_CAPTURAS_URL usa http://localhost:4200. Entra con la cuenta demo compartida (solo
 * consulta), que existe únicamente en la base de pruebas, y no sigue si la cabecera no dice
 * «Base de pruebas». No lee otras credenciales. Las imágenes quedan en tmp/capturas/ (fuera de git).
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { chromium } from 'playwright';

const BASE = (process.env.ERP_CAPTURAS_URL ?? 'http://localhost:4200').replace(/\/+$/, '');
const SALIDA = path.resolve('tmp', 'capturas');
const TAMANOS = [
  { nombre: 'pc', width: 1366, height: 768 },
  { nombre: 'tableta', width: 768, height: 1024 },
  { nombre: 'celular', width: 390, height: 844 },
];

const rutas = process.argv.slice(2);
if (rutas.length === 0 || rutas.some((ruta) => !ruta.startsWith('/'))) {
  console.error('Uso: node scripts/capturas.mjs /empleados /pagos');
  process.exit(1);
}

function opciones({ nombre, width, height }) {
  const tactil = nombre !== 'pc';
  return {
    viewport: { width, height },
    deviceScaleFactor: tactil ? 2 : 1,
    isMobile: tactil,
    hasTouch: tactil,
    locale: 'es-CL',
    timezoneId: 'America/Santiago',
  };
}

async function esperarCarga(pagina) {
  await pagina.waitForLoadState('networkidle', { timeout: 12_000 }).catch(() => undefined);
  await pagina
    .waitForFunction(
      () => !document.querySelector('.erp-workspace-loading__panel, .data-grid-skeleton-box'),
      undefined,
      { timeout: 15_000 },
    )
    .catch(() => undefined);
  await pagina.waitForTimeout(800);
}

async function iniciarSesion(navegador) {
  const contexto = await navegador.newContext(opciones(TAMANOS[0]));
  const pagina = await contexto.newPage();
  await pagina.goto(`${BASE}/login`);
  await pagina.locator('#login-email').fill('demo@demo.cl', { timeout: 15_000 });
  await pagina.locator('#login-password').fill('DEMO1234');
  await pagina.getByRole('button', { name: 'Ingresar', exact: true }).click();
  await pagina.waitForURL(`${BASE}/`, { timeout: 30_000 });
  await pagina.getByText(/^Base de pruebas/).first().waitFor({ timeout: 15_000 });
  const sesion = await contexto.storageState();
  await contexto.close();
  return sesion;
}

async function capturar(navegador, sesion, tamano) {
  const contexto = await navegador.newContext({ ...opciones(tamano), storageState: sesion });
  const pagina = await contexto.newPage();
  const problemas = [];
  for (const ruta of rutas) {
    await pagina.goto(BASE + ruta);
    await esperarCarga(pagina);
    const { actual, desborde } = await pagina.evaluate(() => ({
      actual: location.pathname,
      desborde: document.documentElement.scrollWidth - innerWidth,
    }));
    if (actual !== ruta.split('?')[0]) problemas.push(`${ruta}: la app llevó a ${actual}`);
    if (desborde > 0) problemas.push(`${ruta}: ${desborde} px de desborde horizontal`);
    const nombre = ruta.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'inicio';
    const archivo = path.join(SALIDA, `${nombre}-${tamano.nombre}.png`);
    await pagina.screenshot({ path: archivo });
    console.log(path.relative(process.cwd(), archivo));
  }
  await contexto.close();
  return problemas.map((problema) => `${tamano.nombre} ${problema}`);
}

await fs.mkdir(SALIDA, { recursive: true });
const navegador = await chromium.launch({ executablePath: process.env.ERP_CHROMIUM });
try {
  const sesion = await iniciarSesion(navegador);
  const problemas = await Promise.all(TAMANOS.map((t) => capturar(navegador, sesion, t)));
  for (const problema of problemas.flat()) console.log(`Revisar: ${problema}`);
} finally {
  await navegador.close();
}
