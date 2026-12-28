import { describe, expect, it } from 'vitest';

import { actualizarMonto, anioDeLaRuta, anioPorDeclarar, datosAnioDj } from './dj1887-anio.rules';

describe('año de la DJ 1887', () => {
  it('2026 se declara hasta el 29 de marzo de 2027 (Res. Ex. SII 135 de 2026)', () => {
    const datos = datosAnioDj(2026)!;
    expect(datos).toMatchObject({ anioTributario: 2027, vence: '2027-03-29' });
    expect(datos.porcentajes).toHaveLength(12);
    // Enero se actualiza en 5,0 % y diciembre no se actualiza.
    expect([datos.porcentajes[0], datos.porcentajes[11]]).toEqual([5, 0]);
  });

  it('sin plazo ni porcentajes publicados no hay declaración', () => {
    expect(datosAnioDj(2025)).toBeNull();
    expect(datosAnioDj(2027)).toBeNull();
  });

  it('hasta junio toca el año anterior', () => {
    expect(anioPorDeclarar('2026-12-28')).toBe(2026);
    expect(anioPorDeclarar('2027-03-29')).toBe(2026);
    expect(anioPorDeclarar('2027-07-01')).toBe(2027);
  });

  it('la dirección manda si trae un año', () => {
    expect(anioDeLaRuta('2025', '2026-12-28')).toBe(2025);
    expect(anioDeLaRuta('abc', '2026-12-28')).toBe(2026);
    expect(anioDeLaRuta(undefined, '2026-12-28')).toBe(2026);
  });

  it('actualiza y redondea a pesos enteros', () => {
    expect(actualizarMonto(1_000_000, 4.6)).toBe(1_046_000);
    // 333.333 × 1,023 = 340.999,66
    expect(actualizarMonto(333_333, 2.3)).toBe(341_000);
    expect(actualizarMonto(0, 5)).toBe(0);
    expect(actualizarMonto(850_000, 0)).toBe(850_000);
  });
});
