/**
 * Entorno único de los scripts y E2E que inician sesión o escriben: siempre staging.
 *
 * Lee solo `.env.staging`; nunca `.env` (producción). Si algo no calza con staging, no corre.
 */
import { parse } from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';

const normalizarUrl = (valor) =>
  (valor ?? '').trim().replace(/\/$/, '').replace('.supabase.com', '.supabase.co');

/** Cada variable que elige la base, y de qué variable de staging sale su valor. */
const VARIABLES_DE_BASE = {
  SUPABASE_URL: 'STAGING_SUPABASE_URL',
  E2E_SUPABASE_URL: 'STAGING_SUPABASE_URL',
  SUPABASE_ANON_KEY: 'STAGING_SUPABASE_ANON_KEY',
  E2E_SUPABASE_ANON_KEY: 'STAGING_SUPABASE_ANON_KEY',
  SUPABASE_DB_URL: 'STAGING_DB_URL',
  SUPABASE_DB_URL_LOCAL: 'STAGING_DB_URL',
  DATABASE_URL: 'STAGING_DB_URL',
};

/** Claves que saltan RLS: solo valen si están escritas en `.env.staging`. */
const CLAVES_DE_SERVICIO = ['SUPABASE_SERVICE_ROLE_KEY', 'E2E_SUPABASE_SERVICE_ROLE_KEY'];

function perteneceAlProyecto(dbUrl, supabaseUrl) {
  try {
    const proyecto = new URL(supabaseUrl).hostname.split('.')[0];
    const { hostname, username } = new URL(dbUrl);
    // Conexión directa: db.<proyecto>.supabase.co. Pooler: usuario postgres.<proyecto>.
    return hostname === `db.${proyecto}.supabase.co` || username.split('.')[1] === proyecto;
  } catch {
    return false;
  }
}

/**
 * Cambios a aplicar sobre `env`: un texto fija la variable y `undefined` la borra.
 * Lanza un error, sin valores de las variables, si el entorno no es inequívocamente staging.
 *
 * @param {Record<string, string>} archivo contenido de `.env.staging`
 * @param {Record<string, string | undefined>} env variables del proceso
 * @param {string | undefined} urlAppConfig `supabaseUrl` de `public/app-config.json`
 * @returns {Record<string, string | undefined>}
 */
export function resolverEntornoStaging(archivo, env, urlAppConfig) {
  const staging = {
    STAGING_SUPABASE_URL: normalizarUrl(archivo.STAGING_SUPABASE_URL),
    STAGING_SUPABASE_ANON_KEY: (archivo.STAGING_SUPABASE_ANON_KEY ?? '').trim(),
    STAGING_DB_URL: (archivo.STAGING_DB_URL ?? '').trim(),
  };

  if (!staging.STAGING_SUPABASE_URL) {
    throw new Error('Falta STAGING_SUPABASE_URL en .env.staging.');
  }
  if (normalizarUrl(urlAppConfig) !== staging.STAGING_SUPABASE_URL) {
    throw new Error(
      'public/app-config.json no apunta a staging. Corra npm run config:staging antes.',
    );
  }
  if (
    staging.STAGING_DB_URL &&
    !perteneceAlProyecto(staging.STAGING_DB_URL, staging.STAGING_SUPABASE_URL)
  ) {
    throw new Error(
      'STAGING_DB_URL y STAGING_SUPABASE_URL son de proyectos distintos. Revise .env.staging.',
    );
  }

  const cambios = {};
  // Opciones y usuarios de prueba: manda lo que se haya definido en la terminal.
  for (const [nombre, valor] of Object.entries(archivo)) {
    if (env[nombre] === undefined) cambios[nombre] = valor;
  }
  // Lo que elige la base sale siempre de staging, aunque la terminal traiga otra cosa.
  for (const [nombre, valor] of Object.entries(staging)) cambios[nombre] = valor || undefined;
  for (const [nombre, origen] of Object.entries(VARIABLES_DE_BASE)) {
    cambios[nombre] = staging[origen] || undefined;
  }
  for (const nombre of CLAVES_DE_SERVICIO) cambios[nombre] = archivo[nombre] || undefined;
  return cambios;
}

function leerUrlAppConfig(raiz) {
  const ruta = path.join(raiz, 'public', 'app-config.json');
  if (!fs.existsSync(ruta)) return undefined;
  return JSON.parse(fs.readFileSync(ruta, 'utf8').replace(/^﻿/, '')).supabaseUrl;
}

/**
 * Deja `process.env` apuntando a staging, o termina el proceso con un mensaje claro.
 * Se corre desde la raíz del repo. Sin `import.meta`: Playwright carga este archivo como CommonJS.
 */
export function cargarEntornoStaging() {
  const raiz = process.cwd();
  try {
    const ruta = path.join(raiz, '.env.staging');
    if (!fs.existsSync(ruta)) {
      throw new Error('Falta .env.staging. Copie .env.staging.example y complete los datos.');
    }
    const archivo = parse(fs.readFileSync(ruta, 'utf8'));
    const cambios = resolverEntornoStaging(archivo, process.env, leerUrlAppConfig(raiz));
    for (const [nombre, valor] of Object.entries(cambios)) {
      if (valor === undefined) delete process.env[nombre];
      else process.env[nombre] = valor;
    }
  } catch (error) {
    console.error(
      `[entorno staging] ${error instanceof Error ? error.message : 'No se pudo leer.'}`,
    );
    process.exit(1);
  }
}
