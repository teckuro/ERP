import { describe, expect, it } from 'vitest';

import { diasCorridosPorPagar, valorFeriado } from './vacaciones-por-pagar.rules';

// Art. 73 CT: el saldo hábil se convierte a corridos desde el día siguiente.
describe('feriado por pagar', () => {
  it('sin saldo no hay días', () => {
    expect(diasCorridosPorPagar(0, '2026-03-02')).toBe(0);
    expect(diasCorridosPorPagar(-3, '2026-03-02')).toBe(0);
  });

  it('la fracción se suma al final', () => {
    // Desde el martes 3: dos hábiles y 0,5.
    expect(diasCorridosPorPagar(2.5, '2026-03-02')).toBe(2.5);
    expect(diasCorridosPorPagar(0.75, '2026-03-06')).toBe(0.75);
  });

  it('suma el fin de semana que queda entremedio, no el posterior', () => {
    // Jueves 5: viernes 6, sábado, domingo y lunes 9.
    expect(diasCorridosPorPagar(2, '2026-03-05')).toBe(4);
    expect(diasCorridosPorPagar(1, '2026-03-05')).toBe(1);
  });

  it('suma los feriados legales y los de la empresa', () => {
    // Desde el jueves 30-04: 1 de mayo (viernes), fin de semana y lunes 4.
    expect(diasCorridosPorPagar(1, '2026-04-30')).toBe(4);
    expect(diasCorridosPorPagar(1, '2026-04-30', new Set(['2026-05-04']))).toBe(5);
  });

  it('valoriza con sueldo base / 30', () => {
    expect(valorFeriado(900_000, 4.5)).toBe(135_000);
  });
});
