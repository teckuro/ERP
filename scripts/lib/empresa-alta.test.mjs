// node --test scripts/lib/empresa-alta.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { calcularDv, parseRut, prepararAltaEmpresa } from './empresa-alta.mjs';

const ejemplo = JSON.parse(readFileSync(new URL('../ejemplos/empresa.ejemplo.json', import.meta.url), 'utf8'));
const con = (cambios) => prepararAltaEmpresa({ ...ejemplo, ...cambios });

test('dígito verificador, incluidos 0 y K', () => {
  assert.equal(calcularDv('12345678'), '5');
  assert.equal(calcularDv('76123456'), '0');
  assert.equal(calcularDv('10000013'), 'K');
});

test('parseRut acepta formatos comunes y rechaza un dígito incorrecto', () => {
  assert.deepEqual(parseRut('76.123.456-0'), { rut: '76123456', dv: '0' });
  assert.deepEqual(parseRut('761234560'), { rut: '76123456', dv: '0' });
  assert.equal(parseRut('76.123.456-1'), null);
  assert.equal(parseRut('abc'), null);
  assert.equal(parseRut(null), null);
});

test('el ejemplo es válido y queda normalizado', () => {
  const { errores, datos } = prepararAltaEmpresa(ejemplo);
  assert.deepEqual(errores, []);
  assert.equal(datos.empresa.rut, '76123456');
  assert.equal(datos.empresa.aplica_ley_16744, true);
  assert.equal(datos.empresa.representante_legal_dv, '5');
});

test('no hay empresa sin administrador', () => {
  for (const valor of [undefined, '', 'sin-arroba']) {
    const { errores, datos } = con({ administradorEmail: valor });
    assert.equal(datos, null);
    assert.match(errores.join(), /administradorEmail/);
  }
});

test('solo los datos mínimos: completa sucursal y departamento, sin mutual', () => {
  const { errores, datos } = prepararAltaEmpresa({
    razonSocial: ' Mínima SpA ',
    rut: '761234560',
    administradorEmail: 'Admin@Ejemplo.test',
  });
  assert.deepEqual(errores, []);
  assert.equal(datos.empresa.razon_social, 'Mínima SpA');
  assert.equal(datos.empresa.aplica_ley_16744, false);
  assert.equal(datos.administradorEmail, 'admin@ejemplo.test');
  assert.deepEqual(datos.sucursal, { codigo: 'MAT', nombre: 'Casa Matriz' });
});

test('mutual: exige organismo, tasa no negativa y vigencia coherente', () => {
  assert.match(con({ mutual: {} }).errores.join(), /idOrganismo/);
  assert.match(con({ mutual: { idOrganismo: 1, tasaAdicional: -1 } }).errores.join(), /tasaAdicional/);
  assert.match(
    con({ mutual: { idOrganismo: 1, vigenciaInicio: '2026-02-01', vigenciaFin: '2026-01-01' } }).errores.join(),
    /vigencia/,
  );
});

test('un campo mal escrito es un error, no se ignora', () => {
  assert.match(con({ razonsocial: 'x' }).errores.join(), /Campo desconocido: razonsocial/);
});
