import { describe, expect, it } from 'vitest';

import type { ParametroGeneral } from '../../parametros-generales/models/parametro-general.model';
import { resolverSueldoMinimoTrabajador } from './proceso-mensual-sueldo-minimo.rules';

const parametros = (over: Partial<ParametroGeneral> = {}) =>
  ({
    sueldoMinimo: 553_553,
    sueldoMinimo18a65: 553_553,
    sueldoMinimoMenor18Mayor65: 412_938,
    ...over,
  }) as ParametroGeneral;

const minimo = (nacimiento: string | null, p = parametros()) =>
  resolverSueldoMinimoTrabajador(p, '2026-06', nacimiento)?.valor;

// Montos vigentes desde el 01-05-2026: 553.553 general y 412.938 para <18 y >65.
describe('L4: sueldo mínimo según la edad', () => {
  it.each([
    ['17 años todo el mes', '2008-07-01', 412_938],
    ['cumple 18 el último día del mes', '2008-06-30', 553_553],
    ['18 a 65 años', '1990-01-01', 553_553],
    ['65 años cumplidos', '1961-01-01', 553_553],
    ['cumple 66 durante el mes', '1960-06-15', 553_553],
    ['66 años desde el primer día', '1960-06-01', 412_938],
  ])('%s', (_caso, nacimiento, esperado) => {
    expect(minimo(nacimiento)).toBe(esperado);
  });

  it('sin fecha de nacimiento, o con una inválida, usa el general', () => {
    expect(minimo(null)).toBe(553_553);
    expect(minimo('sin fecha')).toBe(553_553);
  });

  it.each([null, 0])('sin el monto reducido del período (%s) usa el general', (valor) => {
    expect(minimo('2008-07-01', parametros({ sueldoMinimoMenor18Mayor65: valor }))).toBe(553_553);
  });

  it('sin el monto de 18 a 65 usa el sueldo mínimo, y sin ninguno no inventa', () => {
    expect(minimo('1990-01-01', parametros({ sueldoMinimo18a65: null }))).toBe(553_553);
    expect(
      minimo('1990-01-01', parametros({ sueldoMinimo18a65: null, sueldoMinimo: null })),
    ).toBeUndefined();
    expect(resolverSueldoMinimoTrabajador(null, '2026-06', '1990-01-01')).toBeNull();
  });
});
