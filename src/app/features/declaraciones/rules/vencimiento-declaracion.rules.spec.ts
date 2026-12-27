import { describe, expect, it } from 'vitest';

import { textoVencimiento, vencimientoDeclaracion } from './vencimiento-declaracion.rules';

describe('vencimiento de las declaraciones', () => {
  it('Previred vence el 13 del mes siguiente, aunque caiga domingo', () => {
    expect(vencimientoDeclaracion('previred', '2026-11')).toBe('2026-12-13');
    expect(vencimientoDeclaracion('previred', '2026-12')).toBe('2027-01-13');
  });

  it('el Libro vence el día hábil 15 del mes siguiente', () => {
    expect(vencimientoDeclaracion('lre', '2026-11')).toBe('2026-12-22');
    expect(vencimientoDeclaracion('lre', '2026-12')).toBe('2027-01-22');
  });

  it('dice si vence, vence hoy o ya venció', () => {
    expect(textoVencimiento('2026-12-22', '2026-12-21')).toBe('Vence el 22 de diciembre');
    expect(textoVencimiento('2026-12-22', '2026-12-22')).toBe('Vence hoy, 22 de diciembre');
    expect(textoVencimiento('2026-12-22', '2027-01-02')).toBe('Venció el 22 de diciembre');
  });
});
