import { describe, expect, it } from 'vitest';

import type { NominaLiquidacionResumen } from '../../nomina-mensual/models/nomina-consolidacion.models';
import { liquidacionFicticia, nominaFicticia } from '../testing/reportes.fixtures';
import {
  liquidacionesVigentes,
  nominasDelReporte,
  sumarPorPersona,
  versionVigente,
} from './remuneraciones-mes.rules';

const version = (version: number, activo = true, estado = 'generada') =>
  ({ idLiquidacionPeriodo: version, version, activo, estado }) as NominaLiquidacionResumen;

describe('remuneraciones del mes', () => {
  it('excluye anticipos, anuladas y nóminas sin liquidar', () => {
    const nominas = nominasDelReporte([
      nominaFicticia({ id: 'mensual' }),
      nominaFicticia({ id: 'rect', naturaleza: 'rectificacion' }),
      nominaFicticia({ id: 'anticipo', naturaleza: 'anticipo' }),
      nominaFicticia({ id: 'extra', naturaleza: 'pago_extraordinario' }),
      nominaFicticia({ id: 'anulada', estado: 'anulada' }),
      nominaFicticia({ id: 'borrador', estado: 'borrador' }),
    ]);
    expect(nominas.map((n) => n.id).sort()).toEqual(['mensual', 'rect']);
  });

  it('toma una sola versión por nómina: la activa más nueva', () => {
    expect(versionVigente([version(1), version(3, false), version(2)])?.version).toBe(2);
    expect(versionVigente([version(1, true, 'anulada')])).toBeNull();
    expect(versionVigente([])).toBeNull();
  });

  it('suma a la persona sus nóminas; la rectificación agrega solo la diferencia', () => {
    const [persona, ...otras] = sumarPorPersona(
      [
        liquidacionFicticia(),
        liquidacionFicticia({
          idLiquidacionTrabajador: 2,
          haberes: -100_000,
          descuentos: -20_000,
          liquido: -80_000,
          aportes: -5_000,
        }),
      ],
      new Map([[1, 'Ventas']]),
    );
    expect(otras).toEqual([]);
    expect(persona).toMatchObject({
      area: 'Ventas',
      haberes: 900_000,
      descuentos: 180_000,
      liquido: 720_000,
      aportes: 45_000,
    });
  });

  it('manda el centro de costo guardado; sin dato dice «Sin centro de costo»', () => {
    const areas = sumarPorPersona(
      [
        liquidacionFicticia({ centroCosto: 'Taller' }),
        liquidacionFicticia({ idLiquidacionTrabajador: 2, idPersona: null }),
      ],
      new Map([[1, 'Ventas']]),
    ).map((p) => p.area);
    expect(areas).toEqual(['Taller', 'Sin centro de costo']);
  });

  const rectificacion = (id: string, createdAt: string, ...personas: number[]) => ({
    nomina: nominaFicticia({ id, naturaleza: 'rectificacion', nominaOrigenId: 'n1', createdAt }),
    filas: personas.map((idPersona) => liquidacionFicticia({ idPersona, nombre: id })),
  });

  it('por original y persona vale solo la rectificación más reciente que la incluya', () => {
    const original = {
      nomina: nominaFicticia(),
      filas: [liquidacionFicticia({ nombre: 'original' })],
    };
    const filas = liquidacionesVigentes([
      rectificacion('vieja', '2026-12-01', 1, 2),
      original,
      rectificacion('nueva', '2026-12-05', 1),
    ]);
    expect(filas.map((f) => [f.nombre, f.idPersona])).toEqual([
      ['original', 1],
      ['nueva', 1],
      ['vieja', 2],
    ]);
  });

  it('una rectificación sin su original en el mes no se suma', () => {
    expect(liquidacionesVigentes([rectificacion('sola', '2026-12-01', 1)])).toEqual([]);
  });
});
