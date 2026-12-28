import { describe, expect, it } from 'vitest';

import { horasInformadas, montoHorasExtra } from './proceso-mensual-horas-extra.rules';

describe('proceso-mensual-horas-extra.rules', () => {
  // Factores que publica la Dirección del Trabajo para sueldo mensual con recargo del 50 % (art. 32).
  it.each([
    [40, 0.00875],
    [42, 0.0083333],
    [44, 0.0079545],
    [45, 0.0077777],
  ])('con %i horas semanales usa el factor %d', (jornada, factor) => {
    expect(montoHorasExtra(1, jornada, 1)).toBeCloseTo(factor, 6);
  });

  it('multiplica por el sueldo y las horas, con fracciones de hora', () => {
    expect(montoHorasExtra(840_000, 42, 10)).toBeCloseTo(70_000, 6);
    expect(montoHorasExtra(840_000, 42, 1.5)).toBeCloseTo(10_500, 6);
  });

  it('solo lee cantidades positivas que vienen en horas', () => {
    expect(horasInformadas({ cantidad: 6.5, unidad: 'horas' })).toBe(6.5);
    expect(horasInformadas({ cantidad: 2, unidad: ' Horas ' })).toBe(2);
    expect(horasInformadas({ cantidad: 2, unidad: 'dias' })).toBeNull();
    expect(horasInformadas({ cantidad: 2, unidad: null })).toBeNull();
    expect(horasInformadas({ cantidad: 0, unidad: 'horas' })).toBeNull();
    expect(horasInformadas({ cantidad: null, unidad: 'horas' })).toBeNull();
  });
});
