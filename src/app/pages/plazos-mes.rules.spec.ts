import { describe, expect, it } from 'vitest';

import { curvaDelMes, puntoDelDia, ubicarPlazos } from './plazos-mes.rules';

const plazo = (dia: number, rotulo: string) => ({ dia, rotulo, detalle: `${rotulo} completo` });

describe('puntoDelDia', () => {
  it('es plano al comienzo y sube hacia el fin de mes', () => {
    expect(puntoDelDia(1, 31).y).toBe(24);
    expect(puntoDelDia(9, 31).y).toBe(24);
    expect(puntoDelDia(22, 31).y).toBeGreaterThan(puntoDelDia(13, 31).y);
  });

  it.each([28, 29, 30, 31])('un mes de %i días ocupa el mismo ancho', (dias) => {
    const primero = puntoDelDia(1, dias).x;
    expect(primero).toBeGreaterThan(4);
    expect(puntoDelDia(dias, dias).x).toBeCloseTo(100 - primero);
  });
});

describe('ubicarPlazos', () => {
  it('ordena por día y deja en su línea los que están lejos', () => {
    const ubicados = ubicarPlazos([plazo(29, 'C'), plazo(13, 'A'), plazo(22, 'B')], 31);
    expect(ubicados.map(({ dia, lineasAbajo }) => [dia, lineasAbajo])).toEqual([
      [13, 0],
      [22, 0],
      [29, 0],
    ]);
  });

  it('junta los del mismo día sin perder ninguno', () => {
    const [unico, ...resto] = ubicarPlazos([plazo(13, 'A'), plazo(13, 'B')], 30);
    expect(resto).toEqual([]);
    expect(unico.rotulos).toEqual(['A', 'B']);
    expect(unico.detalle).toBe('A completo. B completo');
  });

  it('baja el rótulo de los cercanos hasta que ninguno comparte línea', () => {
    const ubicados = ubicarPlazos([plazo(20, 'A'), plazo(24, 'B'), plazo(24, 'C')], 28);
    expect(ubicados.map(({ lineasAbajo }) => lineasAbajo)).toEqual([2, 0]);
    const tres = ubicarPlazos([plazo(18, 'A'), plazo(23, 'B'), plazo(27, 'C')], 28);
    expect(tres.map(({ lineasAbajo }) => lineasAbajo)).toEqual([2, 1, 0]);
  });
});

it('con dos plazos pegados, el segundo lleva el rótulo arriba', () => {
  const ubicados = ubicarPlazos([plazo(13, 'A'), plazo(26, 'B'), plazo(28, 'C')], 30);
  expect(ubicados.map(({ junto, arriba, lineasAbajo }) => [junto, arriba, lineasAbajo])).toEqual([
    [false, false, 0],
    [true, false, 0],
    [true, true, 0],
  ]);
});

describe('curvaDelMes', () => {
  it('muestra los plazos que vencen en el mes de la fecha', () => {
    const curva = curvaDelMes('2027-01-11');
    expect(curva.mes).toBe('Enero');
    expect(curva.etiqueta).toBe('Plazos de enero de 2027');
    expect(curva.dias).toHaveLength(31);
    expect(curva.plazos.map(({ dia, rotulos }) => [dia, ...rotulos])).toEqual([
      [13, 'Previred'],
      [22, 'Libro DT'],
      [29, 'Sueldos'],
    ]);
    expect(curva.plazos[0].detalle).toBe('Declarar en Previred: 13 de enero');
  });

  it.each([
    ['2027-02-01', 28],
    ['2028-02-29', 29],
    ['2026-09-30', 30],
    ['2026-12-31', 31],
  ])('%s tiene %i días', (hoy, dias) => {
    expect(curvaDelMes(hoy).dias).toHaveLength(dias);
  });

  it('en los próximos diez años siempre hay al menos dos días entre plazos', () => {
    for (let mes = 0; mes < 120; mes++) {
      const hoy = new Date(Date.UTC(2026, mes, 1)).toISOString().slice(0, 10);
      const dias = curvaDelMes(hoy).plazos.map(({ dia }) => dia);
      expect(dias).toHaveLength(3);
      expect(Math.min(dias[1] - dias[0], dias[2] - dias[1]), hoy).toBeGreaterThanOrEqual(2);
    }
  });
});
