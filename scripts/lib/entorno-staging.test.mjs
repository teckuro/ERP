// node --test scripts/lib/entorno-staging.test.mjs
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

import { resolverEntornoStaging } from './entorno-staging.mjs';

const URL_STAGING = 'https://proyectodev.supabase.co';
const archivo = {
  STAGING_SUPABASE_URL: URL_STAGING,
  STAGING_SUPABASE_ANON_KEY: 'anon-dev',
  STAGING_DB_URL: 'postgresql://postgres.proyectodev@pooler.example.com:5432/postgres',
  E2E_SUPABASE_AUTH_EMAIL: 'admin@erp-staging.test',
};
const DB_OTRA = 'postgresql://postgres.otro@pooler.example.com:5432/postgres';

test('las variables que eligen la base salen de staging aunque la terminal traiga otras', () => {
  const heredado = {
    SUPABASE_DB_URL: DB_OTRA,
    DATABASE_URL: DB_OTRA,
    E2E_SUPABASE_URL: 'https://otro.supabase.co',
  };
  const cambios = resolverEntornoStaging(archivo, heredado, URL_STAGING);
  assert.equal(cambios.SUPABASE_DB_URL, archivo.STAGING_DB_URL);
  assert.equal(cambios.SUPABASE_DB_URL_LOCAL, archivo.STAGING_DB_URL);
  assert.equal(cambios.DATABASE_URL, archivo.STAGING_DB_URL);
  assert.equal(cambios.E2E_SUPABASE_URL, URL_STAGING);
  assert.equal(cambios.E2E_SUPABASE_ANON_KEY, 'anon-dev');
});

test('sin STAGING_DB_URL borra la conexión heredada en vez de usarla', () => {
  const { STAGING_DB_URL: _, ...sinDb } = archivo;
  const cambios = resolverEntornoStaging(sinDb, { SUPABASE_DB_URL: DB_OTRA }, URL_STAGING);
  assert.ok('SUPABASE_DB_URL' in cambios);
  assert.equal(cambios.SUPABASE_DB_URL, undefined);
});

test('una service role heredada se borra; solo vale la de staging', () => {
  const heredado = { SUPABASE_SERVICE_ROLE_KEY: 'heredada' };
  const cambios = resolverEntornoStaging(archivo, heredado, URL_STAGING);
  assert.ok('SUPABASE_SERVICE_ROLE_KEY' in cambios);
  assert.equal(cambios.SUPABASE_SERVICE_ROLE_KEY, undefined);

  const conClave = { ...archivo, E2E_SUPABASE_SERVICE_ROLE_KEY: 'de-staging' };
  const otros = resolverEntornoStaging(conClave, heredado, URL_STAGING);
  assert.equal(otros.E2E_SUPABASE_SERVICE_ROLE_KEY, 'de-staging');
});

test('opciones y usuarios de prueba respetan lo definido en la terminal', () => {
  const cambios = resolverEntornoStaging(
    archivo,
    { E2E_SUPABASE_AUTH_EMAIL: 'otra@erp-staging.test' },
    URL_STAGING,
  );
  assert.equal('E2E_SUPABASE_AUTH_EMAIL' in cambios, false);
  assert.equal(
    resolverEntornoStaging(archivo, {}, URL_STAGING).E2E_SUPABASE_AUTH_EMAIL,
    'admin@erp-staging.test',
  );
});

test('no corre si falta la URL de staging o app-config apunta a otra base', () => {
  assert.throws(() => resolverEntornoStaging({}, {}, URL_STAGING), /Falta STAGING_SUPABASE_URL/);
  assert.throws(
    () => resolverEntornoStaging(archivo, {}, 'https://otro.supabase.co'),
    /no apunta a staging/,
  );
  assert.throws(() => resolverEntornoStaging(archivo, {}, undefined), /no apunta a staging/);
});

test('acepta conexión directa y por pooler, y rechaza la de otro proyecto sin mostrarla', () => {
  const directa = 'postgresql://postgres@db.proyectodev.supabase.co:5432/postgres';
  assert.doesNotThrow(() =>
    resolverEntornoStaging({ ...archivo, STAGING_DB_URL: directa }, {}, URL_STAGING),
  );
  for (const mala of [DB_OTRA, 'no-es-url']) {
    assert.throws(
      () => resolverEntornoStaging({ ...archivo, STAGING_DB_URL: mala }, {}, URL_STAGING),
      (error) => /proyectos distintos/.test(error.message) && !error.message.includes(mala),
    );
  }
});

test('ningún smoke, seed, fixture ni E2E carga el entorno por su cuenta', () => {
  const raiz = new URL('../../', import.meta.url);
  const archivos = [
    'playwright.config.ts',
    ...readdirSync(new URL('scripts/', raiz))
      .filter((n) =>
        /^(smoke|seed|limpiar|verify-(empleados|parametros)|.*fixture).*\.mjs$/.test(n),
      )
      .map((n) => `scripts/${n}`),
    ...readdirSync(new URL('tests/', raiz), { recursive: true })
      .map((n) => `tests/${String(n).replaceAll('\\', '/')}`)
      .filter((n) => /\.(ts|mjs)$/.test(n)),
  ];
  const culpables = archivos.filter((n) =>
    /from ['"]dotenv['"]/.test(readFileSync(new URL(n, raiz), 'utf8')),
  );
  assert.deepEqual(culpables, []);
});
