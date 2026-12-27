import { describe, expect, it } from 'vitest';
import { plazoPago } from './plazo-finiquito.rules';

describe('plazoPago', () => {
  it('cuenta los sábados y salta domingos y feriados', () => {
    expect(plazoPago('2026-12-18')).toBe('2026-12-31');
  });

  it('parte el día siguiente al término, aunque sea sábado', () => {
    // Del 6 al 17 de marzo de 2026 hay diez días de lunes a sábado.
    expect(plazoPago('2026-03-05')).toBe('2026-03-17');
  });

  it('cruza el año, salta el 1 de enero y puede vencer un sábado', () => {
    expect(plazoPago('2026-12-28')).toBe('2027-01-09');
  });

  it('con una fecha inválida no hay plazo', () => {
    expect(plazoPago('')).toBeNull();
    expect(plazoPago('2026-02-30')).toBeNull();
  });
});
