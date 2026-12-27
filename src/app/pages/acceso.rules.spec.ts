import { describe, expect, it } from 'vitest';

import {
  correoDeEstado,
  cumpleRequisitosContrasena,
  enlaceTraeError,
  minutosYSegundos,
  motivoCorreo,
  nombrePantalla,
  requisitosContrasena,
  rutaRetorno,
  textoNoCoincide,
} from './acceso.rules';

describe('requisitosContrasena', () => {
  it('sin texto faltan los dos', () => {
    expect(requisitosContrasena('').map((r) => r.cumple)).toEqual([false, false]);
  });

  it.each([
    ['abcde12', [false, true]],
    ['abcdefgh', [true, false]],
    ['12345678', [true, false]],
    ['abcdefg1', [true, true]],
  ])('%s', (valor, esperado) => {
    expect(requisitosContrasena(valor).map((r) => r.cumple)).toEqual(esperado);
    expect(cumpleRequisitosContrasena(valor)).toBe(esperado.every(Boolean));
  });
});

describe('enlaceTraeError', () => {
  it('reconoce el enlace vencido en el hash o en la consulta', () => {
    expect(enlaceTraeError('#error=access_denied&error_code=otp_expired', '')).toBe(true);
    expect(enlaceTraeError('', '?error=access_denied')).toBe(true);
  });

  it('un enlace vigente no trae error', () => {
    expect(enlaceTraeError('', '')).toBe(false);
    expect(enlaceTraeError('#type=recovery', '?code=abc')).toBe(false);
  });
});

describe('motivoCorreo', () => {
  it.each([
    ['', 'Escriba su correo.'],
    ['camila', 'El correo está incompleto.'],
    ['camila@empresa', 'El correo está incompleto.'],
    ['camila@empresa.cl', null],
  ])('%s', (correo, esperado) => {
    expect(motivoCorreo(correo)).toBe(esperado);
  });
});

describe('textoNoCoincide', () => {
  it('avisa cuántos intentos quedan solo desde dos', () => {
    expect(textoNoCoincide(4)).toBe('El correo o la contraseña no coinciden.');
    expect(textoNoCoincide(3)).toBe('El correo o la contraseña no coinciden.');
    expect(textoNoCoincide(2)).toContain('Le quedan 2 intentos.');
    expect(textoNoCoincide(1)).toContain('Le queda 1 intento.');
  });
});

describe('rutaRetorno', () => {
  it.each([
    ['/empleados?vista=lista', '/empleados?vista=lista'],
    [null, '/'],
    ['', '/'],
    ['https://otro.test', '/'],
    ['//otro.test', '/'],
    ['/\\otro.test', '/'],
    ['/login?returnUrl=/login', '/'],
  ])('%s', (valor, esperado) => {
    expect(rutaRetorno(valor)).toBe(esperado);
  });
});

describe('nombrePantalla', () => {
  it('usa el nombre del menú, también para las páginas de adentro', () => {
    expect(nombrePantalla('/empleados')).toBe('Empleados');
    expect(nombrePantalla('/empleados/12/ficha?pestana=contrato')).toBe('Empleados');
    expect(nombrePantalla('/remuneraciones/novedades-mensuales')).toBe('Movimientos');
  });

  it('no nombra el inicio ni una dirección desconocida', () => {
    expect(nombrePantalla('/')).toBeNull();
    expect(nombrePantalla('/gane-un-premio')).toBeNull();
    expect(nombrePantalla('/empleados-falsos')).toBeNull();
  });
});

it('minutosYSegundos', () => {
  expect(minutosYSegundos(60)).toBe('1:00');
  expect(minutosYSegundos(9)).toBe('0:09');
});

it('correoDeEstado solo acepta texto', () => {
  expect(correoDeEstado({ correo: 'a@b.cl' })).toBe('a@b.cl');
  expect(correoDeEstado({ correo: 3 })).toBe('');
  expect(correoDeEstado(undefined)).toBe('');
});
