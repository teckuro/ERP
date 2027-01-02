#!/usr/bin/env node
/**
 * Revisa una maqueta completa de una vez: cada estado, en PC, tableta y celular.
 *
 *   node recorrer.mjs maqueta.html --salida carpeta [--escala 0,2,4,8] [--estados inicial,error]
 *                     [--zona main]
 *   node recorrer.mjs maqueta.html --salida carpeta --cuadros "button.abrir" [--desde detalle]
 *                     [--tamano celular]
 *
 * Los estados salen de <html data-estados="inicial cargando error">; cada uno se abre con #nombre.
 * Por cada estado usa `medir.mjs` (skill pixel-perfecto), guarda sus capturas y avisa si:
 *   - hay errores de JavaScript, o algo se pide a otro servidor;
 *   - un estado se ve igual que el inicial, o sea, no está dibujado.
 * Deja `lamina-pc.png`, `lamina-tableta.png` y `lamina-celular.png`: todos los estados juntos.
 * Con --cuadros solo pulsa ese elemento y guarda cinco momentos de la animación en `cuadros.png`.
 * Parte del primer estado, o del que diga --desde: así se ve también cómo se cierra algo.
 * --zona mide solo dentro de ese elemento: sirve para dejar fuera el menú y la cabecera copiados.
 *
 * Termina con código 1 si hay algo que corregir y 2 si no pudo revisar.
 */
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const ejecutar = promisify(execFile);
const aqui = path.dirname(fileURLToPath(import.meta.url));
const MEDIDOR = path.join(aqui, '..', 'pixel-perfecto', 'medir.mjs');
const TAMANOS = { pc: [1366, 768], tableta: [768, 1024], celular: [390, 844] };
const MOMENTOS = [0, 60, 140, 240, 420];

function leerOpciones(argumentos) {
  const opciones = {
    archivo: '',
    salida: '',
    escala: '',
    estados: '',
    zona: '',
    cuadros: '',
    desde: '',
    tamano: 'pc',
  };
  for (let i = 0; i < argumentos.length; i++) {
    const clave = argumentos[i].replace(/^--/, '');
    if (!argumentos[i].startsWith('--')) opciones.archivo = argumentos[i];
    else if (clave in opciones && clave !== 'archivo' && argumentos[i + 1])
      opciones[clave] = argumentos[++i];
    else throw new Error(`No conozco la opción ${argumentos[i]}, o le falta su valor`);
  }
  if (!opciones.archivo || !fs.existsSync(opciones.archivo)) throw new Error('Falta el archivo');
  if (!TAMANOS[opciones.tamano]) throw new Error('--tamano es pc, tableta o celular');
  if (!opciones.salida) throw new Error('Falta --salida carpeta');
  return opciones;
}

function cargarChromium() {
  for (const base of [path.join(process.cwd(), 'x.js'), import.meta.url]) {
    try {
      return createRequire(base)('playwright').chromium;
    } catch {
      // Se prueba la base siguiente.
    }
  }
  throw new Error('No encuentro Playwright. Ejecute desde un proyecto que lo tenga instalado.');
}

async function abrirNavegador() {
  const chromium = cargarChromium();
  const propio = fs.existsSync(chromium.executablePath()) ? undefined : '/opt/pw-browsers/chromium';
  const executablePath = process.env.CHROMIUM_PATH || propio;
  return chromium.launch(executablePath ? { executablePath } : {});
}

/** `medir.mjs` sale con 1 cuando hay hallazgos: eso no es una falla. */
async function medir(url, carpeta, { escala, zona }) {
  const argumentos = [MEDIDOR, url, '--json', '--capturas', carpeta];
  if (escala) argumentos.push('--escala', escala);
  if (zona) argumentos.push('--zona', zona);
  const opciones = { maxBuffer: 64 * 1024 * 1024 };
  const { stdout } = await ejecutar(process.execPath, argumentos, opciones).catch((error) => {
    if (error.code === 1) return error;
    throw new Error(error.stderr?.trim() || error.message);
  });
  return JSON.parse(stdout);
}

/** Abre un estado, anota errores y pedidos a otros servidores. */
async function escuchar(navegador, url) {
  const pagina = await navegador.newPage({ viewport: { width: 1366, height: 768 } });
  const avisos = new Set();
  pagina.on('pageerror', (e) => avisos.add(`error de JavaScript: ${e.message.split('\n')[0]}`));
  pagina.on('console', (m) => {
    if (m.type() === 'error') avisos.add(`error en la consola: ${m.text().slice(0, 120)}`);
  });
  pagina.on('request', (r) => {
    if (/^(https?|wss?):/.test(r.url())) avisos.add(`pide algo de afuera: ${r.url().slice(0, 80)}`);
  });
  await pagina.goto(url, { waitUntil: 'load' });
  await pagina.waitForTimeout(300);
  await pagina.close();
  return [...avisos];
}

/** Junta varias imágenes con su nombre en una sola. */
async function lamina(navegador, imagenes, ancho, columnas, destino) {
  const celda = (i) =>
    `<figure><figcaption>${i.nombre}</figcaption><img src="data:image/png;base64,${fs.readFileSync(i.ruta, 'base64')}"></figure>`;
  const pagina = await navegador.newPage({
    viewport: { width: columnas * (ancho + 16) + 16, height: 400 },
  });
  await pagina.setContent(`<style>
    body{margin:16px;background:#d5d9df;font:600 14px/20px system-ui;display:grid;gap:16px;
      grid-template-columns:repeat(${columnas},${ancho}px)}
    figure{margin:0}img{display:block;width:100%}figcaption{padding-bottom:4px}
  </style>${imagenes.map(celda).join('')}`);
  await pagina.screenshot({ path: destino, fullPage: true });
  await pagina.close();
}

async function fotografiar(navegador, url, { cuadros: selector, salida, tamano }) {
  const [width, height] = TAMANOS[tamano];
  const pagina = await navegador.newPage({ viewport: { width, height } });
  const fotos = [];
  for (const momento of MOMENTOS) {
    // Se repite desde cero en cada momento y se congela: una captura tarda más que un cuadro.
    // Pasar por una página vacía borra el ancla que dejó el clic anterior.
    await pagina.goto('about:blank');
    await pagina.goto(url, { waitUntil: 'load' });
    await pagina.waitForTimeout(200);
    await pagina.locator(selector).first().click({ timeout: 5000 });
    await pagina.evaluate(
      (ms) =>
        new Promise((listo) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              for (const a of document.getAnimations()) {
                a.pause();
                a.currentTime = ms;
              }
              listo();
            }),
          ),
        ),
      momento,
    );
    const ruta = path.join(salida, `.cuadro-${momento}.png`);
    await pagina.screenshot({ path: ruta });
    fotos.push({ nombre: `${momento} ms`, ruta });
  }
  await lamina(
    navegador,
    fotos,
    width > 700 ? 640 : 320,
    width > 700 ? 2 : 5,
    path.join(salida, 'cuadros.png'),
  );
  fotos.forEach((f) => fs.rmSync(f.ruta));
  await pagina.close();
}

async function principal() {
  const opciones = leerOpciones(process.argv.slice(2));
  const base = pathToFileURL(path.resolve(opciones.archivo)).href;
  const html = fs.readFileSync(opciones.archivo, 'utf8');
  const declarados = opciones.estados || html.match(/<html[^>]*data-estados="([^"]*)"/)?.[1] || '';
  const estados = declarados.split(/[\s,]+/).filter(Boolean);
  if (estados.length === 0) throw new Error('Falta <html data-estados="inicial cargando error">');
  if (estados.some((e) => !/^[\w-]+$/.test(e)))
    throw new Error('Un estado se escribe con letras, números y guiones');
  fs.mkdirSync(opciones.salida, { recursive: true });

  const navegador = await abrirNavegador();
  let porCorregir = 0;
  const conviene = new Map();
  const sueltos = new Set();
  try {
    if (opciones.cuadros) {
      await fotografiar(navegador, `${base}#${opciones.desde || estados[0]}`, opciones);
      console.log(`Mire ${path.join(opciones.salida, 'cuadros.png')}`);
      return;
    }
    // Tres estados a la vez: más páginas abiertas hacen que se mida la pantalla a medio cargar.
    const pendientes = [...estados];
    const revisados = new Map();
    const revisar = async () => {
      for (let estado = pendientes.shift(); estado; estado = pendientes.shift()) {
        const url = `${base}#${estado}`;
        const carpeta = path.join(opciones.salida, estado);
        revisados.set(
          estado,
          await Promise.all([medir(url, carpeta, opciones), escuchar(navegador, url)]),
        );
      }
    };
    await Promise.all([revisar(), revisar(), revisar()]);
    const iniciales = {};
    for (const estado of estados) {
      const carpeta = path.join(opciones.salida, estado);
      const [medidas, avisos] = revisados.get(estado);
      const debe = medidas.flatMap(({ tamano, medida }) =>
        medida.hallazgos
          .filter((h) => h.nivel === 'debe')
          .map((h) => `${tamano} [${h.regla}] ${h.donde}: ${h.detalle}`),
      );
      for (const { medida } of medidas)
        for (const h of medida.hallazgos.filter((x) => x.nivel === 'conviene')) {
          if (h.regla === 'espacios fuera de la escala') {
            h.detalle.split(', ').forEach((v) => sueltos.add(parseFloat(v)));
            continue;
          }
          // Lo que se repite en cada fila es una sola causa.
          const clave = `[${h.regla}] ${h.donde.startsWith('columna') ? h.donde : h.donde.split(' «')[0]}: ${h.detalle}`;
          conviene.set(clave, (conviene.get(clave) ?? new Set()).add(estado));
        }
      const fotos = Object.values(TAMANOS).map(([w, h]) =>
        fs.readFileSync(path.join(carpeta, `${w}x${h}.png`)),
      );
      if (estado === estados[0]) iniciales.fotos = fotos;
      else if (fotos.every((f, i) => f.equals(iniciales.fotos[i])))
        avisos.push(`se ve igual que «${estados[0]}»: no está dibujado`);
      const todo = [...avisos, ...debe];
      porCorregir += todo.length;
      console.log(`${todo.length ? 'CORREGIR' : 'bien    '}  ${estado}`);
      todo.slice(0, 12).forEach((t) => console.log(`            ${t}`));
      if (todo.length > 12) console.log(`            y ${todo.length - 12} más`);
    }
    for (const [nombre, [w, h]] of Object.entries(TAMANOS)) {
      const imagenes = estados.map((e) => ({
        nombre: e,
        ruta: path.join(opciones.salida, e, `${w}x${h}.png`),
      }));
      const [ancho, columnas] = { pc: [800, 2], tableta: [480, 3], celular: [320, 5] }[nombre];
      const destino = path.join(opciones.salida, `lamina-${nombre}.png`);
      await lamina(navegador, imagenes, ancho, Math.min(columnas, estados.length), destino);
    }
  } finally {
    await navegador.close();
  }
  if (sueltos.size) {
    const valores = [...sueltos].sort((a, b) => a - b).join(', ');
    console.log(`\nEspacios fuera de la escala, en todos los estados: ${valores}`);
  }
  if (conviene.size) {
    console.log(`\nConviene (corrija o justifique en una línea): ${conviene.size}`);
    for (const [texto, donde] of [...conviene].slice(0, 40)) {
      const cuales = donde.size > 3 ? `${donde.size} estados` : [...donde].join(', ');
      console.log(`  ${texto} (${cuales})`);
    }
    if (conviene.size > 40) console.log(`  y ${conviene.size - 40} más`);
  }
  console.log(`\n${estados.length} estados en 3 tamaños. Por corregir: ${porCorregir}.`);
  console.log(`Mire las láminas: ${opciones.salida}`);
  process.exitCode = porCorregir ? 1 : 0;
}

principal().catch((error) => {
  console.error(
    `No se pudo revisar: ${error instanceof Error ? error.message.split('\n')[0] : 'error desconocido'}`,
  );
  process.exitCode = 2;
});
