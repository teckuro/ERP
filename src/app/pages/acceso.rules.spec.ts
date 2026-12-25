import { describe, expect, it } from 'vitest';

import { cumpleRequisitosContrasena, enlaceTraeError, requisitosContrasena } from './acceso.rules';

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
