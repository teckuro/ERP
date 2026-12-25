import { describe, expect, it } from 'vitest';

import { claseConcepto, mesesBase, pagaDeMas } from './meses-base.rules';

const haber = (codigoLre: string | null, monto = 1000, codigo: string | null = null) => ({
  tipo: 'haber',
  codigo,
  codigoLre,
  monto,
});

describe('claseConcepto', () => {
  it.each([
    ['2101', 'sueldo'],
    ['2102', 'horas_extra'],
    ['2103', 'variable'],
    ['2104', 'variable'],
    ['2106', 'gratificacion'],
    ['2110', 'esporadico'],
    ['2111', 'otro_fijo'],
    ['2113', 'variable'],
    ['2122', 'esporadico'],
    ['2301', 'colacion'],
    ['2302', 'movilizacion'],
    ['2311', 'asignacion_familiar'],
    ['2314', 'esporadico'],
    ['2201', 'esporadico'],
  ])('el código %s del Libro es %s', (codigo, clase) => {
    expect(claseConcepto(haber(codigo))).toBe(clase);
  });

  it('sin código del Libro lo deduce del concepto, y si no, lo toma como fijo', () => {
    expect(claseConcepto(haber(null, 1000, 'SUELDO_BASE'))).toBe('sueldo');
    expect(claseConcepto(haber(null, 1000, 'ZONA_EXTREMA'))).toBe('otro_fijo');
  });

  it('descuentos y cotizaciones no entran', () => {
    expect(claseConcepto({ tipo: 'descuento', codigo: 'AFP', codigoLre: '3141', monto: 1 })).toBe(
      null,
    );
  });
});

describe('mesesBase', () => {
  const fila = (periodo: string, diasTrabajados: number | null, monto: number) => ({
    periodo,
    diasTrabajados,
    conceptos: [haber('2101', monto)],
  });

  it('une la original y la rectificación del mismo mes', () => {
    const [mes] = mesesBase([fila('2026-11', 30, 900), fila('2026-11', null, 100)], '2020-01-01');
    expect(mes.completo).toBe(true);
    expect(mes.conceptos.map((c) => c.monto)).toEqual([900, 100]);
  });

  it('no está completo con menos de 30 días o con ingreso a mitad de mes', () => {
    const meses = mesesBase([fila('2026-10', 25, 1), fila('2026-11', 30, 1)], '2026-10-15');
    expect(meses.map((m) => m.completo)).toEqual([false, true]);
    expect(mesesBase([fila('2026-10', 30, 1)], '2026-10-15')[0].completo).toBe(false);
  });

  it('sin liquidaciones no hay meses', () => {
    expect(mesesBase([], '2020-01-01')).toEqual([]);
  });
});

describe('pagaDeMas', () => {
  it('con término a mitad de mes rechaza más días que los corridos, o sin dato', () => {
    expect(pagaDeMas(30, '2020-03-10', '2026-12-18')).toBe(true);
    expect(pagaDeMas(null, '2020-03-10', '2026-12-18')).toBe(true);
    expect(pagaDeMas(18, '2020-03-10', '2026-12-18')).toBe(false);
  });

  it('cuenta desde el ingreso si fue ese mes, y no revisa a fin de mes', () => {
    expect(pagaDeMas(10, '2026-12-10', '2026-12-18')).toBe(true);
    expect(pagaDeMas(9, '2026-12-10', '2026-12-18')).toBe(false);
    expect(pagaDeMas(30, '2020-03-10', '2026-12-31')).toBe(false);
  });
});
