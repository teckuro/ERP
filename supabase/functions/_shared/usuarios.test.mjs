import assert from 'node:assert/strict';
import { test } from 'node:test';

import { detalleErrorParaLog, errorEmail, errorNombre, errorPassword, esUuid } from './usuarios.ts';

test('la contraseña exige 8 caracteres, letras y números', () => {
  assert.equal(errorPassword('clave123'), null);
  for (const mala of [undefined, null, 12345678, '', 'abc1234', 'solo-letras', '12345678']) {
    assert.ok(errorPassword(mala), String(mala));
  }
});

test('la contraseña no supera lo que bcrypt compara (72 bytes)', () => {
  assert.equal(errorPassword('a1'.repeat(36)), null);
  assert.ok(errorPassword('a1'.repeat(36) + 'x'));
  assert.ok(errorPassword('ñ1'.repeat(30)));
});

test('el nombre tiene entre 3 y 120 caracteres y no admite marcas', () => {
  assert.equal(errorNombre(' Ana Pérez '), null);
  for (const malo of [undefined, 'Al', 'a'.repeat(121), 'Ana <b>', 'Ana\nPérez']) {
    assert.ok(errorNombre(malo), String(malo));
  }
});

test('el correo tiene formato y largo válidos', () => {
  assert.equal(errorEmail('persona@empresa.test'), null);
  for (const malo of [undefined, 'persona', 'a b@c.cl', `${'a'.repeat(250)}@c.cl`]) {
    assert.ok(errorEmail(malo));
  }
});

test('el id de usuario es un UUID', () => {
  assert.ok(esUuid('0b0f9c3e-1111-4222-8333-444455556666'));
  assert.ok(!esUuid('../admin'));
  assert.ok(!esUuid(undefined));
});

test('el log no lleva el mensaje, que puede traer el correo', () => {
  const error = {
    name: 'AuthApiError',
    code: 'email_exists',
    status: 422,
    message: 'a@b.cl ya existe',
  };
  assert.equal(detalleErrorParaLog(error), 'AuthApiError email_exists 422');
  assert.equal(detalleErrorParaLog('texto'), 'desconocido');
});
