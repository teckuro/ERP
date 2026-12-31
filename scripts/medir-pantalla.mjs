#!/usr/bin/env node
/**
 * Mide si una pantalla está puesta al píxel, en PC, tableta y celular.
 *
 *   ERP_CAPTURAS_URL=<dirección> node scripts/medir-pantalla.mjs / /vencimientos
 *
 * Revisa cada elemento visible: medidas con fracción de píxel, letras fuera de la escala, texto
 * cortado, etiquetas de campo en dos líneas y desborde horizontal. Usa la misma cuenta demo de
 * solo consulta y las mismas variables que scripts/capturas.mjs. Termina con error si encuentra algo.
 */
import process from 'node:process';
import { chromium } from 'playwright';

const BASE = (process.env.ERP_CAPTURAS_URL ?? 'http://localhost:4200').replace(/\/+$/, '');
const TAMANOS = [
  ['pc', { viewport: { width: 1366, height: 768 } }],
  ['tableta', { viewport: { width: 768, height: 1024 }, hasTouch: true }],
  ['celular', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }],
];
const LOCAL = { locale: 'es-CL', timezoneId: 'America/Santiago' };

const rutas = process.argv.slice(2);
if (rutas.length === 0 || rutas.some((ruta) => !ruta.startsWith('/'))) {
  console.error('Uso: node scripts/medir-pantalla.mjs / /vencimientos');
  process.exit(1);
}

/** Corre dentro de la página. Los márgenes `auto` y los anchos en % quedan fuera: el navegador los
 *  ajusta al píxel al pintar. */
function medir() {
  const LETRAS = new Set([12, 13, 14, 16, 18, 24, 32, 40]);
  const MEDIDAS = [
    'fontSize',
    'lineHeight',
    'paddingTop',
    'paddingRight',
    'paddingBottom',
    'paddingLeft',
    'marginTop',
    'marginBottom',
    'rowGap',
    'columnGap',
    'borderTopLeftRadius',
  ];
  const hallazgos = new Map();
  const anotar = (texto) => hallazgos.set(texto, (hallazgos.get(texto) ?? 0) + 1);
  const nombre = (e) => `${e.tagName.toLowerCase()}${e.classList[0] ? `.${e.classList[0]}` : ''}`;
  // La hoja imprimible usa las medidas del papel, no las de la pantalla.
  for (const e of document.querySelectorAll('body *')) {
    const caja = e.getBoundingClientRect();
    if (caja.width <= 1 || caja.height <= 1 || e.closest('svg, [hidden], .erp-doc-sheet')) continue;
    const estilo = getComputedStyle(e);
    if (estilo.visibility === 'hidden') continue;
    const conTexto = [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
    for (const medida of MEDIDAS) {
      if (!conTexto && (medida === 'fontSize' || medida === 'lineHeight')) continue;
      const valor = Number.parseFloat(estilo[medida]);
      if (estilo[medida].endsWith('px') && Math.abs(valor - Math.round(valor)) > 0.02) {
        anotar(`${medida} ${valor.toFixed(2)} px en ${nombre(e)}`);
      }
    }
    if (!conTexto) continue;
    const letra = Number.parseFloat(estilo.fontSize);
    if (!LETRAS.has(Math.round(letra * 100) / 100)) anotar(`letra de ${letra} px en ${nombre(e)}`);
    if (
      estilo.overflowX === 'hidden' &&
      estilo.textOverflow !== 'ellipsis' &&
      e.scrollWidth > e.clientWidth + 1
    ) {
      anotar(`texto cortado en ${nombre(e)}`);
    }
  }
  // Una etiqueta partida, sola o por su ícono, baja su campo y lo desalinea del vecino.
  for (const fila of document.querySelectorAll('.field-label-row')) {
    if (fila.getBoundingClientRect().height > 24) {
      anotar(`etiqueta en dos líneas: ${fila.innerText.replace(/\s+/g, ' ').trim()}`);
    }
  }
  const desborde = document.documentElement.scrollWidth - innerWidth;
  if (desborde > 0) anotar(`${desborde} px de desborde horizontal`);
  return [...hallazgos].map(([texto, veces]) => (veces > 1 ? `${texto} (${veces})` : texto));
}

const navegador = await chromium.launch({ executablePath: process.env.ERP_CHROMIUM });
try {
  const contexto = await navegador.newContext({ ...LOCAL, ...TAMANOS[0][1] });
  const pagina = await contexto.newPage();
  await pagina.goto(`${BASE}/login`);
  await pagina.locator('#login-email').fill('demo@demo.cl', { timeout: 15_000 });
  await pagina.locator('#login-password').fill('DEMO1234');
  await pagina.getByRole('button', { name: 'Ingresar', exact: true }).click();
  await pagina.waitForURL(`${BASE}/`, { timeout: 30_000 });
  await pagina
    .getByText(/^Base de pruebas/)
    .first()
    .waitFor({ timeout: 15_000 });
  const storageState = await contexto.storageState();
  await contexto.close();

  const resultados = await Promise.all(
    TAMANOS.map(async ([tamano, opciones]) => {
      const vista = await navegador.newContext({ ...LOCAL, ...opciones, storageState });
      const hoja = await vista.newPage();
      const lineas = [];
      for (const ruta of rutas) {
        await hoja.goto(BASE + ruta);
        await hoja.waitForLoadState('networkidle', { timeout: 12_000 }).catch(() => undefined);
        // Con la pantalla de espera a la vista no se mide nada: mejor fallar que dar un falso bien.
        await hoja.waitForFunction(
          () => !document.querySelector('.erp-workspace-loading__panel, .data-grid-skeleton-box'),
          undefined,
          { timeout: 20_000 },
        );
        await hoja.waitForTimeout(800);
        for (const hallazgo of await hoja.evaluate(medir)) {
          lineas.push(`${tamano} ${ruta}: ${hallazgo}`);
        }
      }
      return lineas;
    }),
  );
  const lineas = resultados.flat();
  console.log(lineas.length ? lineas.join('\n') : 'Todo cae en píxeles enteros.');
  process.exitCode = lineas.length ? 1 : 0;
} finally {
  await navegador.close();
}
