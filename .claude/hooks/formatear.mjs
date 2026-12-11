#!/usr/bin/env node
/**
 * Hook de formateo con Prettier para Claude Code, en dos fases:
 *
 *   node formatear.mjs antes    (PreToolUse  Edit|Write)
 *   node formatear.mjs despues  (PostToolUse Edit|Write)
 *
 * Por qué dos fases: la mayoría de los archivos del repo aún no cumple Prettier. Formatear
 * a ciegas convertiría un cambio de 3 líneas en un diff del archivo completo, contra la regla
 * de «diff mínimo» de AGENTS.md. Por eso solo se formatea un archivo que era nuevo o que ya
 * cumplía Prettier antes de la edición.
 *
 * - Usa el Prettier local (node_modules) y .prettierrc / .editorconfig del repo.
 * - `endOfLine: 'auto'`: respeta CRLF/LF de cada archivo (el repo usa core.autocrlf).
 * - Respeta .gitignore y .prettierignore.
 * - Nunca falla: ante cualquier problema sale con 0 y no toca nada.
 */
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

const DIR_MARCAS = path.join(os.tmpdir(), 'claude-erp-formato');
const VIGENCIA_MARCA_MS = 60 * 60 * 1000;

async function leerStdin() {
  let texto = '';
  for await (const trozo of process.stdin) texto += trozo;
  return texto;
}

async function cargarPrettier(raiz) {
  try {
    const requerir = createRequire(path.join(raiz, 'package.json'));
    // require.resolve entrega la entrada CommonJS: al importarla, la API queda en `default`.
    const modulo = await import(pathToFileURL(requerir.resolve('prettier')).href);
    const api = typeof modulo.format === 'function' ? modulo : modulo.default;
    return typeof api?.format === 'function' && typeof api.getFileInfo === 'function' ? api : null;
  } catch {
    return null; // Prettier no instalado: no se formatea.
  }
}

function rutaMarca(sesion, archivo) {
  const clave = createHash('sha1').update(`${sesion}\n${archivo.toLowerCase()}`).digest('hex');
  return path.join(DIR_MARCAS, `${clave}.marca`);
}

async function existe(ruta) {
  try {
    await fs.access(ruta);
    return true;
  } catch {
    return false;
  }
}

async function limpiarMarcasViejas() {
  try {
    const ahora = Date.now();
    for (const nombre of await fs.readdir(DIR_MARCAS)) {
      const ruta = path.join(DIR_MARCAS, nombre);
      const info = await fs.stat(ruta);
      if (ahora - info.mtimeMs > VIGENCIA_MARCA_MS) await fs.rm(ruta, { force: true });
    }
  } catch {
    // Sin carpeta de marcas todavía.
  }
}

/** Opciones de Prettier para el archivo, o null si Prettier no lo formatea o lo ignora. */
async function opcionesPara(prettier, archivo, raiz) {
  const info = await prettier.getFileInfo(archivo, {
    ignorePath: [path.join(raiz, '.gitignore'), path.join(raiz, '.prettierignore')],
  });
  if (info.ignored || !info.inferredParser) return null;
  const config = (await prettier.resolveConfig(archivo, { editorconfig: true })) ?? {};
  return { ...config, filepath: archivo, endOfLine: 'auto' };
}

async function antes(prettier, archivo, raiz, marca) {
  await fs.rm(marca, { force: true });
  await limpiarMarcasViejas();
  const opciones = await opcionesPara(prettier, archivo, raiz);
  if (!opciones) return;

  let estado = 'nuevo';
  if (await existe(archivo)) {
    const contenido = await fs.readFile(archivo, 'utf8');
    if (!(await prettier.check(contenido, opciones))) return; // Heredado sin formato: no se toca.
    estado = 'limpio';
  }
  await fs.mkdir(DIR_MARCAS, { recursive: true });
  await fs.writeFile(marca, estado, 'utf8');
}

async function despues(prettier, archivo, raiz, marca) {
  if (!(await existe(marca))) return;
  await fs.rm(marca, { force: true });
  const opciones = await opcionesPara(prettier, archivo, raiz);
  if (!opciones || !(await existe(archivo))) return;

  const contenido = await fs.readFile(archivo, 'utf8');
  const formateado = await prettier.format(contenido, opciones);
  if (formateado !== contenido) await fs.writeFile(archivo, formateado, 'utf8');
}

async function main() {
  const fase = process.argv[2];
  const entrada = JSON.parse(await leerStdin());
  const ruta = entrada?.tool_input?.file_path;
  if (typeof ruta !== 'string' || ruta.length === 0) return;

  const raiz = process.env.CLAUDE_PROJECT_DIR || entrada.cwd || process.cwd();
  const archivo = path.resolve(raiz, ruta);
  const relativa = path.relative(raiz, archivo);
  if (relativa.startsWith('..') || path.isAbsolute(relativa)) return; // Fuera del repo.

  const prettier = await cargarPrettier(raiz);
  if (!prettier) return;

  const marca = rutaMarca(entrada.session_id ?? 'sin-sesion', archivo);
  if (fase === 'antes') await antes(prettier, archivo, raiz, marca);
  else if (fase === 'despues') await despues(prettier, archivo, raiz, marca);
}

try {
  await main();
} catch {
  // El formateo es una comodidad: nunca bloquea ni rompe una edición.
}
process.exit(0);
