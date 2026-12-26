// node --test scripts/lib/release-bd.test.mjs
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

import {
  MIGRACIONES,
  archivoDe,
  conexionEsDelProyecto,
  decidirPaso,
  proyectoDeUrl,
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
});

test('cada migración se comprueba y se registra antes de su COMMIT', () => {
  for (const migracion of MIGRACIONES) {
    const sql = sqlAplicar(migracion, leer(migracion));
    const commit = sql.search(/^COMMIT;$/m);
    assert.ok(sql.indexOf('$release$') < commit, migracion.nombre);
    assert.ok(sql.indexOf(`VALUES ('${migracion.version}')`) < commit, migracion.nombre);
  }
});

test('acepta CRLF y rechaza un archivo con más de una transacción', () => {
  const m = { version: '1', nombre: 'x', presente: 'TRUE' };
  assert.match(sqlAplicar(m, 'BEGIN;\r\nSELECT 1;\r\nCOMMIT;\r\n'), /VALUES \('1'\)/);
  assert.throws(() => sqlAplicar(m, 'BEGIN;\nCOMMIT;\nBEGIN;\nCOMMIT;\n'));
  assert.throws(() => sqlAplicar(m, 'SELECT 1;\n'));
});

test('solo se aplica lo que falta', () => {
  assert.equal(decidirPaso({ registrada: true, presente: true }), 'lista');
  assert.equal(decidirPaso({ registrada: false, presente: true }), 'registrar');
  assert.equal(decidirPaso({ registrada: false, presente: false }), 'aplicar');
  assert.equal(decidirPaso({ registrada: true, presente: false }), 'revisar');
});

test('la conexión SQL tiene que ser del mismo proyecto que la URL', () => {
  assert.equal(proyectoDeUrl(`https://${ID}.supabase.co`), ID);
  assert.equal(proyectoDeUrl('http://localhost:54321'), null);
  assert.equal(proyectoDeUrl(undefined), null);
  const url = (usuario, host) => `postgresql://${usuario}@${host}:5432/postgres`;
  assert.ok(conexionEsDelProyecto(url('postgres', `db.${ID}.supabase.co`), ID));
  assert.ok(conexionEsDelProyecto(url(`postgres.${ID}`, 'pooler.supabase.com'), ID));
  assert.ok(!conexionEsDelProyecto(url('postgres.otro', 'pooler.supabase.com'), ID));
  assert.ok(!conexionEsDelProyecto('', ID));
});
