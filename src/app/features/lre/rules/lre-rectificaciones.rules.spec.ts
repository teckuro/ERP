import { describe, expect, it } from 'vitest';

import {
  crearConcepto,
  crearLiquidacion,
} from '../../liquidaciones-oficiales/testing/liquidaciones.fixtures';
import { crearNominaResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import {
  rectificacionesDe,
  unirRectificaciones,
  type DetalleLiquidacion,
  type RectificacionLibro,
} from './lre-rectificaciones.rules';

const detalle = (
  idPersona: number,
  montos: Record<string, number>,
  totales: Partial<DetalleLiquidacion['trabajador']> = {},
): DetalleLiquidacion => ({
  trabajador: crearLiquidacion({ idPersona, diasTrabajados: 30, ...totales }),
  conceptos: Object.entries(montos).map(([codigoLre, monto]) =>
    crearConcepto({ codigoLre, nombre: codigoLre, monto }),
  ),
});

const rectificacion = (
  idNomina: string,
  detalles: DetalleLiquidacion[],
  idsPersona = detalles.map((d) => d.trabajador.idPersona!),
): RectificacionLibro => ({ idNomina, detalles, idsPersona: new Set(idsPersona) });

const montos = (d: DetalleLiquidacion) =>
  Object.fromEntries(d.conceptos.map((c) => [c.codigoLre, c.monto]));

describe('unirRectificaciones (M20)', () => {
  it('suma la diferencia a la baja y deja a los demás igual', () => {
    const [ana, beto] = unirRectificaciones(
      [
        detalle(1, { '2101': 500_000, '2110': 30_000 }, { totalHaberes: 530_000 }),
        detalle(2, { '2101': 600_000 }),
      ],
      [rectificacion('r1', [detalle(1, { '2110': -10_000 }, { totalHaberes: -10_000 })])],
    );
    expect(montos(ana)).toEqual({ '2101': 500_000, '2110': 20_000 });
    expect(ana.trabajador.totalHaberes).toBe(520_000);
    expect(ana.idNominaRectificacion).toBe('r1');
    expect(montos(beto)).toEqual({ '2101': 600_000 });
    expect(beto.idNominaRectificacion).toBeNull();
  });

  it('el concepto anulado desaparece y el nuevo se agrega', () => {
    const [ana] = unirRectificaciones(
      [detalle(1, { '2110': 30_000 })],
      [rectificacion('r1', [detalle(1, { '2110': -30_000, '2111': 5_000 })])],
    );
    expect(montos(ana)).toEqual({ '2111': 5_000 });
  });

  it('usa los días del mes corregido, no los suma', () => {
    const [ana] = unirRectificaciones(
      [detalle(1, {})],
      [rectificacion('r1', [detalle(1, { '2101': -50_000 }, { diasTrabajados: 27 })])],
    );
    expect(ana.trabajador.diasTrabajados).toBe(27);
  });

  it('con dos rectificaciones vale solo la más reciente de cada persona', () => {
    const [ana, beto] = unirRectificaciones(
      [detalle(1, { '2101': 100 }), detalle(2, { '2101': 100 })],
      [
        rectificacion('r2', [detalle(1, { '2101': 20 })]),
        rectificacion('r1', [detalle(1, { '2101': 10 }), detalle(2, { '2101': 5 })]),
      ],
    );
    expect(montos(ana)).toEqual({ '2101': 120 });
    expect(montos(beto)).toEqual({ '2101': 105 });
  });

  it('si la última la dejó igual que la original, la anterior no se aplica', () => {
    const [ana] = unirRectificaciones(
      [detalle(1, { '2101': 100 })],
      [rectificacion('r2', [], [1]), rectificacion('r1', [detalle(1, { '2101': 10 })])],
    );
    expect(montos(ana)).toEqual({ '2101': 100 });
    expect(ana.idNominaRectificacion).toBeNull();
  });

  it('no pierde a quien solo está en la rectificación', () => {
    const filas = unirRectificaciones(
      [detalle(1, {})],
      [rectificacion('r1', [detalle(9, { '2101': 10 })])],
    );
    expect(filas.map((f) => f.trabajador.idPersona)).toEqual([1, 9]);
  });

  it('redondea cada parte: la original pudo guardar centavos', () => {
    const [ana] = unirRectificaciones(
      [detalle(1, { '2101': 426_666.67 })],
      [rectificacion('r1', [detalle(1, { '2101': 1_000 })])],
    );
    expect(montos(ana)).toEqual({ '2101': 427_667 });
  });
});

describe('rectificacionesDe', () => {
  it('trae las de esa nómina con liquidaciones, la más nueva primero', () => {
    const rect = (id: string, createdAt: string, cambios = {}) =>
      crearNominaResumen({
        id,
        createdAt,
        naturaleza: 'rectificacion',
        nominaOrigenId: 'nov',
        estado: 'cerrada',
        evidenciaCalculo: { idCalculoPeriodo: 1 },
        ...cambios,
      } as Parameters<typeof crearNominaResumen>[0]);
    const ids = rectificacionesDe('nov', [
      rect('vieja', '2026-12-01'),
      rect('nueva', '2026-12-05'),
      rect('anulada', '2026-12-06', { estado: 'anulada' }),
      rect('de-otra', '2026-12-07', { nominaOrigenId: 'oct' }),
    ]).map((n) => n.id);
    expect(ids).toEqual(['nueva', 'vieja']);
  });
});
