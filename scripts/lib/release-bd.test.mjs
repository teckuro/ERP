// node --test scripts/lib/release-bd.test.mjs
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

import {
  MIGRACIONES,
  archivoDe,
  decidirPaso,
  resolverProduccion,
  sqlAplicar,
} from './release-bd.mjs';

const carpeta = new URL('../../supabase/migrations/', import.meta.url);
const leer = (migracion) => readFileSync(new URL(archivoDe(migracion), carpeta), 'utf8');
const ID = 'abcdefghijklmnopqrst';

test('las versiones van en orden y no se repiten en la carpeta', () => {
  const versiones = MIGRACIONES.map(({ version }) => version);
  assert.deepEqual(versiones, [...new Set(versiones)].sort());
  const recientes = readdirSync(carpeta)
    .map((archivo) => archivo.split('_')[0])
    .filter((version) => version >= versiones[0]);
  assert.equal(new Set(recientes).size, recientes.length);
  // Una migración que no está en la lista no llegaría a producción.
  // Excepción: corrige datos de ejemplo de enero de 2024 y quedó fuera de la lista desde el inicio.
  const aparte = ['20261225180000_param_iusc02_tramos_enero_2024.sql'];
  const nombres = readdirSync(carpeta).filter(
    (archivo) => archivo.split('_')[0] >= versiones[0] && !aparte.includes(archivo),
  );
  assert.deepEqual(nombres.sort(), MIGRACIONES.map(archivoDe).sort());
});

test('cada migración se comprueba y se registra antes de su COMMIT', () => {
  for (const migracion of MIGRACIONES) {
    const sql = sqlAplicar(migracion, leer(migracion));
    const commit = sql.search(/^COMMIT;$/im);
    assert.ok(sql.indexOf('$release$') < commit, migracion.nombre);
    assert.ok(sql.indexOf(`VALUES ('${migracion.version}')`) < commit, migracion.nombre);
  }
});

test('acepta CRLF y minúsculas, y rechaza un archivo con más de una transacción', () => {
  const m = { version: '1', nombre: 'x', presente: 'TRUE' };
  assert.match(sqlAplicar(m, 'BEGIN;\r\nSELECT 1;\r\nCOMMIT;\r\n'), /VALUES \('1'\)/);
  assert.match(sqlAplicar(m, 'begin;\nselect 1;\ncommit;\n'), /VALUES \('1'\)/);
  assert.throws(() => sqlAplicar(m, 'BEGIN;\nCOMMIT;\nbegin;\ncommit;\n'));
  assert.throws(() => sqlAplicar(m, 'BEGIN;\nCOMMIT;\nBEGIN;\nCOMMIT;\n'));
  assert.throws(() => sqlAplicar(m, 'SELECT 1;\n'));
});

test('solo se aplica lo que falta', () => {
  assert.equal(decidirPaso({ registrada: true, presente: true }), 'lista');
  assert.equal(decidirPaso({ registrada: false, presente: true }), 'registrar');
  assert.equal(decidirPaso({ registrada: false, presente: false }), 'aplicar');
  assert.equal(decidirPaso({ registrada: true, presente: false }), 'revisar');
});

test('producción sale de SUPABASE_DB_URL y no puede ser staging', () => {
  const clave = 'x';
  const url = (usuario, host) => `postgresql://${usuario}:${clave}@${host}:5432/postgres`;
  const directa = url('postgres', `db.${ID}.supabase.co`);
  const pooler = url(`postgres.${ID}`, 'aws-0.pooler.supabase.com');
  const otro = 'z'.repeat(20);

  assert.equal(resolverProduccion({ SUPABASE_DB_URL: directa }, {}).proyecto, ID);
  assert.equal(resolverProduccion({ SUPABASE_DB_URL: pooler }, {}).proyecto, ID);
  const conUrl = { SUPABASE_DB_URL: pooler, SUPABASE_URL: `https://${ID}.supabase.co` };
  assert.equal(resolverProduccion(conUrl, {}).proyecto, ID);

  assert.throws(() => resolverProduccion({}, {}), /defina SUPABASE_DB_URL/);
  assert.throws(() => resolverProduccion({ SUPABASE_DB_URL: url('postgres', 'localhost') }, {}));
  assert.throws(
    () => resolverProduccion({ ...conUrl, SUPABASE_URL: `https://${otro}.supabase.co` }, {}),
    /proyectos distintos/,
  );
  assert.throws(
    () => resolverProduccion(conUrl, { STAGING_SUPABASE_URL: `https://${ID}.supabase.co` }),
    /apunta a staging/,
  );
  assert.throws(
    () => resolverProduccion({ SUPABASE_DB_URL: pooler }, { STAGING_DB_URL: directa }),
    /apunta a staging/,
  );
});
