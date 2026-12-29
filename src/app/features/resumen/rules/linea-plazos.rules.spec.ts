import { describe, expect, it } from 'vitest';

import type { PlazoMensual } from '../../vencimientos/rules/plazos-regla.rules';
import { ubicarHitos } from './linea-plazos.rules';

const HOY = '2026-12-29';
const plazo = (fecha: string, dias: number): PlazoMensual => ({
  id: fecha,
  fecha,
  dias,
  titulo: fecha,
  corto: fecha,
  obligacion: 'previred',
  periodo: '2026-12',
  destino: null,
});
const forma = (plazos: PlazoMensual[], principal: number) =>
  ubicarHitos(plazos, HOY, principal).map((h) => [h.columna, h.nivel, h.alReves]);

describe('ubicarHitos', () => {
  it('pone cada plazo en su día sin que una línea cruce otro texto', () => {
    const plazos = [plazo('2027-01-13', 15), plazo('2027-01-22', 24), plazo('2027-01-29', 31)];
    expect(forma(plazos, 3)).toEqual([
      [16, 'bajo', false],
      [25, 'bajo', false],
      [32, 'alto', true],
    ]);
  });

  it('lejos del principal y sin vecino va arriba', () => {
    expect(forma([plazo('2027-01-20', 22)], 1)).toEqual([[23, 'alto', false]]);
  });

  it('escribe cuándo y descarta lo que no cabe en la regla', () => {
    const [hito, ...resto] = ubicarHitos(
      [plazo('2027-01-13', 15), plazo('2027-03-01', 62)],
      HOY,
      1,
    );
    expect(hito).toMatchObject({ dia: '13', mes: 'enero', cuando: 'En 15 días' });
    expect(resto).toEqual([]);
  });
});
