/** Correr con: npm run test:edge */
import assert from 'node:assert/strict';
import test from 'node:test';

import { origenPermitido } from './origenes.ts';

const ERP = 'https://erp.ejemplo.cl';
const OTRO = 'https://erp2.ejemplo.cl';
const LOCAL = 'http://localhost:4200';

test('producción: acepta cada origen de la lista y rechaza el resto', () => {
  const config = { lista: `${ERP}/, ${OTRO}`, ambiente: undefined };
  assert.equal(origenPermitido(ERP, config), true);
  assert.equal(origenPermitido(OTRO, config), true);
  assert.equal(origenPermitido('https://malo.cl', config), false);
  assert.equal(origenPermitido(`${ERP}.malo.cl`, config), false);
  assert.equal(origenPermitido(null, config), false);
});

test('producción: localhost se rechaza aunque esté en la lista', () => {
  for (const local of [LOCAL, 'http://127.0.0.1:4200', 'http://[::1]:4200', 'http://a.localhost']) {
    assert.equal(origenPermitido(local, { lista: `${ERP},${local}`, ambiente: 'prod' }), false);
  }
});

test('producción: sin lista, con * o con comodín, se rechaza', () => {
  for (const lista of [undefined, '', '*', 'https://*.ejemplo.cl']) {
    assert.equal(origenPermitido(ERP, { lista, ambiente: undefined }), false);
  }
});

test('dev: permite localhost si está en la lista', () => {
  assert.equal(origenPermitido(LOCAL, { lista: `${ERP},${LOCAL}`, ambiente: 'dev' }), true);
  assert.equal(origenPermitido(LOCAL, { lista: ERP, ambiente: 'dev' }), false);
});

test('dev: el comodín cubre los previews, pero no otro dominio', () => {
  const config = { lista: 'https://erp-*-equipo.vercel.app', ambiente: 'dev' };
  assert.equal(origenPermitido('https://erp-git-develop-equipo.vercel.app', config), true);
  assert.equal(origenPermitido('https://erp-x.malo.cl/-equipo.vercel.app', config), false);
  assert.equal(origenPermitido('https://erp-x-otro.vercel.app', config), false);
});

test('dev: sin lista acepta cualquiera', () => {
  assert.equal(origenPermitido(LOCAL, { lista: undefined, ambiente: 'dev' }), true);
});
