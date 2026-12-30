import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  correoDemo,
  enlaceDemo,
  esToken,
  huella,
  huellaConClave,
  ipDeSolicitud,
  leerCodigo,
  nuevoCodigo,
  nuevoToken,
  revisarSolicitud,
} from './demo.ts';

const buena = {
  correo: ' Ana@Empresa.test ',
  nombre: ' Ana Pérez ',
  empresa: 'Los Aromos',
  telefono: '+56 9 1234 5678',
  acepta: true,
};

test('normaliza una solicitud correcta; el teléfono es opcional', () => {
  assert.deepEqual(revisarSolicitud(buena), {
    ok: true,
    datos: {
      correo: 'ana@empresa.test',
      nombre: 'Ana Pérez',
      empresa: 'Los Aromos',
      telefono: '+56 9 1234 5678',
    },
  });
  assert.equal(revisarSolicitud({ ...buena, telefono: undefined }).ok, true);
});

test('rechaza cada dato incorrecto y la falta de aceptación', () => {
  for (const malo of [
    { correo: 'ana' },
    { nombre: 'A' },
    { nombre: 42 },
    { empresa: '' },
    { empresa: 'a'.repeat(121) },
    { empresa: '<b>x</b>' },
    { telefono: 'llámeme' },
    { acepta: 'true' },
    { acepta: undefined },
  ]) {
    const r = revisarSolicitud({ ...buena, ...malo });
    assert.ok(!r.ok && !r.robot && r.error, JSON.stringify(malo));
  }
});

test('el campo oculto delata a un robot', () => {
  assert.deepEqual(revisarSolicitud({ ...buena, sitio: 'http://x' }), { ok: false, robot: true });
});

test('el token es largo, distinto cada vez y va tras el #', () => {
  const token = nuevoToken();
  assert.ok(esToken(token));
  assert.notEqual(token, nuevoToken());
  assert.equal(new URL(enlaceDemo('https://demo.test', token)).hash, `#${token}`);
  for (const malo of [undefined, '', 'corto', `${token}x`, `${token.slice(1)}/`]) {
    assert.ok(!esToken(malo));
  }
});

test('el código es de 8 letras fáciles de copiar, y se lee aunque lo escriban distinto', () => {
  const codigos = new Set(Array.from({ length: 200 }, nuevoCodigo));
  assert.equal(codigos.size, 200);
  for (const codigo of codigos) assert.match(codigo, /^[A-HJKMNP-Z2-9]{8}$/);
  assert.equal(leerCodigo(' abcd-2345 '), 'ABCD2345');
  for (const malo of ['', 'ABC', 'ABCD-23456', "ABCD234'", null, 12345678]) {
    assert.equal(leerCodigo(malo), null);
  }
});

test('las huellas tienen el formato que exige la base', async () => {
  assert.match(await huella('a'), /^[0-9a-f]{64}$/);
  assert.notEqual(await huellaConClave('1.2.3.4', 'k1'), await huellaConClave('1.2.3.4', 'k2'));
});

test('la IP que escribe el cliente no gana a la de Cloudflare', () => {
  const headers = new Headers({
    'x-forwarded-for': '9.9.9.9, 1.1.1.1',
    'cf-connecting-ip': '1.1.1.1',
  });
  assert.equal(ipDeSolicitud(headers), '1.1.1.1');
  assert.equal(ipDeSolicitud(new Headers()), 'desconocida');
});

test('el nombre no inyecta HTML en el correo', () => {
  const { html } = correoDemo('<img src=x>', 'https://demo.test/abrir-demo#t');
  assert.ok(!html.includes('<img'));
});
