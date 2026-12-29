import { describe, expect, it } from 'vitest';

import {
  calcularRebajaZonaExtrema,
  porcentajeDeTerritorio,
  sueldoGrado1A,
} from './proceso-mensual-zona-extrema.rules';

describe('rebaja de zona extrema (DL 889, art. 13)', () => {
  const grado1A = 745_136;

  it('bajo el tope: renta por p / (100 + p)', () => {
    expect(calcularRebajaZonaExtrema({ base: 1_000_000, porcentaje: 56, grado1A })).toBe(358_974);
  });

  it('sobre el tope: sueldo grado 1-A por p', () => {
    expect(calcularRebajaZonaExtrema({ base: 2_000_000, porcentaje: 56, grado1A })).toBe(417_276);
  });

  it.each([
    [0, 56],
    [-1, 56],
    [1_000_000, 0],
    [1_000_000, Number.NaN],
  ])('base %d y porcentaje %d: sin rebaja', (base, porcentaje) => {
    expect(calcularRebajaZonaExtrema({ base, porcentaje, grado1A })).toBe(0);
  });

  it('sueldo grado 1-A según las circulares del SII', () => {
    expect(sueldoGrado1A('2025-11')).toBeNull();
    expect(sueldoGrado1A('2026-05')).toEqual({ monto: 734_848, porConfirmar: false });
    expect(sueldoGrado1A('2026-06')).toEqual({ monto: 745_136, porConfirmar: false });
    expect(sueldoGrado1A('2027-01')).toEqual({ monto: 745_136, porConfirmar: false });
    expect(sueldoGrado1A('2027-02')).toEqual({ monto: 745_136, porConfirmar: true });
  });

  it('el territorio trae el porcentaje de la ley aumentado en 40 %', () => {
    expect(porcentajeDeTerritorio('Arica')).toBe(56);
    expect(porcentajeDeTerritorio(' puerto williams e isla navarino ')).toBe(147);
    expect(porcentajeDeTerritorio('Camarones, Codpa o Poconchile')).toBe(77);
    expect(porcentajeDeTerritorio('Palena')).toBeNull();
    expect(porcentajeDeTerritorio(null)).toBeNull();
  });
});
