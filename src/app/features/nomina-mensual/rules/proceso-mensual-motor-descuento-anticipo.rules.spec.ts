import { describe, expect, it } from 'vitest';

import type { LineaLiquidacionCalculada } from '../models/proceso-mensual.model';
import {
  avisosAnticipoEnRectificacion,
  descontarAnticipoNomina,
} from './proceso-mensual-motor-descuento-anticipo.rules';

const linea = (codigo: string, monto: number, descripcion = codigo): LineaLiquidacionCalculada => ({
  codigo,
  descripcion,
  monto,
  origen: 'entrada_mensual',
});
const anticipo = (monto: number, sinPago = 0, porCerrar = 0) => ({ monto, sinPago, porCerrar });
const total = (lineas: readonly LineaLiquidacionCalculada[]) =>
  lineas.reduce((suma, l) => suma + l.monto, 0);

describe('descontarAnticipoNomina', () => {
  it('sin anticipo no cambia los descuentos', () => {
    const descuentos = [linea('PRESTAMO', 10000), linea('ANTICIPO', 50000)];
    expect(descontarAnticipoNomina(descuentos, undefined, 1)).toEqual({
      descuentos,
      monto: 0,
      issues: [],
    });
  });

  it('agrega una línea con el origen que revisa la base', () => {
    const r = descontarAnticipoNomina([linea('PRESTAMO', 10000)], anticipo(400000), 1);
    expect(r.monto).toBe(400000);
    expect(r.descuentos.at(-1)).toMatchObject({
      codigo: 'ANTICIPO_NOMINA',
      monto: 400000,
      origen: 'nomina_anticipo',
    });
    expect(total(r.descuentos)).toBe(410000);
    expect(r.issues.map((i) => [i.codigo, i.severidad])).toEqual([['ANTICIPO_DESCONTADO', 'INFO']]);
  });

  it('un anticipo ya digitado por el mismo total se descuenta una sola vez', () => {
    for (const digitados of [
      [linea('ANTICIPO', 400000)],
      [linea('ANTICIPO', 150000), linea('D-12', 250000, 'Anticipo de sueldo')],
    ]) {
      const r = descontarAnticipoNomina(
        [linea('PRESTAMO', 10000), ...digitados],
        anticipo(400000),
        1,
      );
      expect(total(r.descuentos)).toBe(410000);
      expect(r.issues.some((i) => i.codigo === 'ANTICIPO_YA_DIGITADO')).toBe(true);
    }
  });

  it('por otro monto descuenta ambos y lo advierte', () => {
    const r = descontarAnticipoNomina([linea('ANTICIPO', 50000)], anticipo(400000), 1);
    expect(total(r.descuentos)).toBe(450000);
    expect(r.issues.find((i) => i.codigo === 'ANTICIPO_POSIBLE_DUPLICADO')?.severidad).toBe(
      'ADVERTENCIA',
    );
  });

  it('un anticipo sin aprobar no se descuenta y se advierte', () => {
    const r = descontarAnticipoNomina([], anticipo(0, 0, 400000), 1);
    expect(r.descuentos).toEqual([]);
    expect(r.issues.map((i) => i.codigo)).toEqual(['ANTICIPO_POR_CERRAR']);
  });

  it('informa cuando falta registrar el pago, pero lo descuenta igual', () => {
    const r = descontarAnticipoNomina([], anticipo(400000, 400000), 1);
    expect(r.monto).toBe(400000);
    expect(r.issues[0].mensaje).toContain('Falta registrar el pago');
  });
});

describe('avisosAnticipoEnRectificacion', () => {
  const lineaNomina = (monto: number): LineaLiquidacionCalculada => ({
    ...linea('ANTICIPO_NOMINA', monto),
    origen: 'nomina_anticipo',
  });
  const avisos = (diferencia: LineaLiquidacionCalculada[], porCerrar = 0) => {
    const r = descontarAnticipoNomina(
      [linea('ANTICIPO', 50000)],
      anticipo(450000, 450000, porCerrar),
      1,
    );
    return avisosAnticipoEnRectificacion(r.issues, r.descuentos, diferencia);
  };

  it('si ya venía descontado en la original, no avisa que se descontó', () => {
    expect(avisos([])).toEqual([]);
  });

  it('conserva el aviso de un anticipo sin cerrar', () => {
    expect(avisos([], 100000).map((i) => i.codigo)).toEqual(['ANTICIPO_POR_CERRAR']);
  });

  it('si la original no lo descontó, conserva los avisos del cálculo', () => {
    const r = avisos([lineaNomina(450000)]);
    expect(r.map((i) => i.codigo)).toEqual(['ANTICIPO_POSIBLE_DUPLICADO', 'ANTICIPO_DESCONTADO']);
    expect(r[1].mensaje).toContain('Falta registrar el pago');
  });

  it('si el monto cambió, informa solo la diferencia', () => {
    expect(avisos([lineaNomina(50000)]).at(-1)?.mensaje).toContain('se descuentan $50.000 más');
    expect(avisos([lineaNomina(-50000)]).at(-1)?.mensaje).toContain('se devuelven $50.000');
  });

  it('no toca los avisos de otros temas', () => {
    const otro = {
      codigo: 'OTRO',
      severidad: 'INFO' as const,
      mensaje: 'Otro',
      origen: 'entrada_mensual',
    };
    expect(avisosAnticipoEnRectificacion([otro], [], [])).toEqual([otro]);
  });
});
