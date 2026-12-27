import { describe, expect, it } from 'vitest';

import { diaHabilDelMes, esDiaHabil, feriadosDe } from './feriados';

describe('feriados de Chile', () => {
  it('2025: calendario oficial completo (los de elecciones se fijan por ley cada vez)', () => {
    expect([...feriadosDe(2025)].sort()).toEqual([
      '2025-01-01',
      '2025-04-18',
      '2025-04-19',
      '2025-05-01',
      '2025-05-21',
      '2025-06-20',
      '2025-06-29',
      '2025-07-16',
      '2025-08-15',
      '2025-09-18',
      '2025-09-19',
      '2025-10-12',
      '2025-10-31',
      '2025-11-01',
      '2025-12-08',
      '2025-12-25',
    ]);
  });

  it.each([
    ['2024-06-20', 'pueblos indígenas en año bisiesto'],
    ['2024-09-20', 'viernes después de Fiestas Patrias, Ley 20.215'],
    ['2023-01-02', 'lunes después de Año Nuevo, Ley 20.983'],
    ['2023-06-26', 'San Pedro y San Pablo del jueves 29, Ley 19.668'],
    ['2023-10-09', 'encuentro de dos mundos del jueves 12, Ley 19.668'],
    ['2023-10-27', 'iglesias evangélicas del martes 31, Ley 20.299'],
    ['2018-09-17', 'lunes antes de Fiestas Patrias, Ley 20.215'],
  ])('%s es feriado: %s', (fecha) => {
    expect(esDiaHabil(fecha)).toBe(false);
  });

  it.each([
    [2024, 20],
    [2025, 20],
    [2026, 21],
    [2027, 21],
    [2028, 20],
    [2029, 20],
  ])('Ley 21.357: en %i los Pueblos Indígenas son el %i de junio', (anio, dia) => {
    const solsticio = [`${anio}-06-20`, `${anio}-06-21`].filter((f) => feriadosDe(anio).has(f));
    expect(solsticio).toEqual([`${anio}-06-${dia}`]);
  });

  it('antes de la Ley 21.357 (2021) no hay feriado de los Pueblos Indígenas', () => {
    expect(feriadosDe(2019).has('2019-06-20')).toBe(false);
    expect(feriadosDe(2019).has('2019-06-21')).toBe(false);
  });

  it('cuenta de lunes a viernes sin feriados', () => {
    expect(diaHabilDelMes('2026-12', 1)).toBe('2026-12-01');
    // El martes 8 de diciembre no cuenta.
    expect(diaHabilDelMes('2026-12', 15)).toBe('2026-12-22');
    expect(diaHabilDelMes('2027-01', 15)).toBe('2027-01-22');
  });
});
