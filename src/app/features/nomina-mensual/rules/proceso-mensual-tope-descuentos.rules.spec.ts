import { describe, expect, it } from 'vitest';

import type { LineaLiquidacionCalculada } from '../models/proceso-mensual.model';
import { avisosTopeDescuentos } from './proceso-mensual-tope-descuentos.rules';

const linea = (
  monto: number,
  over: Partial<LineaLiquidacionCalculada> = {},
): LineaLiquidacionCalculada => ({
  codigo: 'PRESTAMO',
  descripcion: 'Préstamo',
  monto,
  origen: 'descuento_recurrente',
  codigoLre: '3188',
  ...over,
});
const vivienda = (monto: number) =>
  linea(monto, { codigo: 'VIVIENDA', descripcion: 'Cuota vivienda', codigoLre: '3181' });

describe('M6: topes del art. 58 del Código del Trabajo', () => {
  it('el 15 % exacto cumple y un peso más avisa', () => {
    expect(avisosTopeDescuentos([linea(150_000)], 1_000_000)).toEqual([]);
    const [aviso, ...resto] = avisosTopeDescuentos([linea(150_001)], 1_000_000);
    expect(aviso).toContain('superan el 15 %');
    expect(aviso).toContain('150.001');
    expect(resto).toEqual([]);
  });

  it('suma todos los descuentos acordados', () => {
    expect(avisosTopeDescuentos([linea(80_000), linea(80_000)], 1_000_000)).toHaveLength(1);
  });

  it('vivienda y educación tienen su propio tope de 30 %', () => {
    expect(avisosTopeDescuentos([vivienda(300_000)], 1_000_000)).toEqual([]);
    expect(avisosTopeDescuentos([vivienda(300_001)], 1_000_000)[0]).toContain('30 %');
    // Cada uno dentro de su tope: juntos llegan justo al 45 %.
    expect(avisosTopeDescuentos([linea(150_000), vivienda(300_000)], 1_000_000)).toEqual([]);
  });

  it('avisa también si el conjunto supera el 45 %', () => {
    const avisos = avisosTopeDescuentos([linea(200_000), vivienda(300_000)], 1_000_000);
    expect(avisos).toHaveLength(2);
    expect(avisos[1]).toContain('45 %');
  });

  it.each([
    ['anticipo', { codigo: 'ANTICIPO', descripcion: 'Anticipo de remuneracion', codigoLre: null }],
    ['anticipo de una nómina', { codigo: 'ANTICIPO_NOMINA', origen: 'nomina_anticipo' }],
    ['cuota sindical', { codigo: 'CUOTA', descripcion: 'Cuota mensual', codigoLre: '3171' }],
    ['última cuota sindical', { codigo: 'CUOTA', descripcion: 'Cuota mensual', codigoLre: '3180' }],
    ['pensión de alimentos', { codigo: 'RET', descripcion: 'Retención', codigoLre: '3186' }],
    ['crédito de caja', { codigo: 'CCAF', descripcion: 'Crédito', codigoLre: '3110' }],
    ['APV', { codigo: 'APV', descripcion: 'APV', origen: 'apv', codigoLre: null }],
  ])('no cuenta %s', (_nombre, over) => {
    expect(avisosTopeDescuentos([linea(900_000, over)], 1_000_000)).toEqual([]);
  });

  it('sin remuneración no compara', () => {
    expect(avisosTopeDescuentos([linea(10_000)], 0)).toEqual([]);
  });
});
