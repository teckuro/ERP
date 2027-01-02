import { describe, expect, it } from 'vitest';

import { juntarPorDia, plazosDelMes } from './plazos-mes.rules';

const plazo = (dia: number, rotulo: string) => ({ dia, rotulo, detalle: `${rotulo} completo` });

describe('juntarPorDia', () => {
  it('ordena por día', () => {
    const plazos = juntarPorDia([plazo(29, 'C'), plazo(13, 'A'), plazo(22, 'B')]);
    expect(plazos.map(({ dia }) => dia)).toEqual([13, 22, 29]);
  });

  it('junta los del mismo día sin perder ninguno', () => {
    expect(juntarPorDia([plazo(13, 'A'), plazo(13, 'B')])).toEqual([
      { dia: 13, rotulos: ['A', 'B'], detalle: 'A completo. B completo' },
    ]);
  });
});

describe('plazosDelMes', () => {
  it('muestra los plazos que vencen en el mes de la fecha', () => {
    const mes = plazosDelMes('2027-01-11');
    expect(mes.mes).toBe('Enero');
    expect(mes.etiqueta).toBe('Plazos de enero de 2027');
    expect(mes.hoy).toBe(11);
    expect(mes.plazos.map(({ dia, rotulos }) => [dia, ...rotulos])).toEqual([
      [13, 'Previred'],
      [22, 'Libro DT'],
      [29, 'Sueldos'],
    ]);
    expect(mes.plazos[0].detalle).toBe('Declarar en Previred: 13 de enero');
  });

  it.each([
    ['2027-02-01', 28],
    ['2028-02-29', 29],
    ['2026-09-30', 30],
    ['2026-12-31', 31],
  ])('%s tiene %i días', (hoy, dias) => {
    expect(plazosDelMes(hoy).diasDelMes).toBe(dias);
  });
});
