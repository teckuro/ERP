import { describe, expect, it } from 'vitest';

import type { NovedadMensual } from '../novedades/models/novedad-mensual.model';
import { categoriaDeRegistrado, itemsDeRegistrados } from './movimientos-registrados.rules';

const novedad = (cambios: Partial<NovedadMensual> = {}): NovedadMensual =>
  ({
    idNovedad: 1,
    periodo: '2026-12',
    idPersona: 10,
    idContrato: 20,
    idConcepto: 5,
    categoria: 'haber_variable',
    tipoMovimiento: 'haber',
    cantidad: null,
    unidad: null,
    monto: 340_000,
    fechaEvento: null,
    estado: 'aprobada',
    observacion: null,
    codigoMotivoAusencia: null,
    ...cambios,
  }) as NovedadMensual;

const LICENCIA: Partial<NovedadMensual> = {
  idNovedad: 2,
  idConcepto: null,
  categoria: 'licencia_permiso',
  tipoMovimiento: 'informativo',
  cantidad: 5,
  unidad: 'dias',
  monto: null,
  fechaEvento: '2026-12-21',
  codigoMotivoAusencia: 'LICENCIA_MEDICA',
};

describe('itemsDeRegistrados', () => {
  it('una comisión autorizada entra con su concepto y su monto', () => {
    expect(itemsDeRegistrados([novedad()], [{ idConcepto: 5, nombre: 'Comisión' }])).toEqual([
      expect.objectContaining({
        itemId: 'reg::1',
        origen: 'registrado',
        estado: 'aplicado',
        concepto: 'Comisión',
        categoria: 'haber',
        monto: 340_000,
      }),
    ]);
  });

  it('una licencia dice su motivo, sus días y desde y hasta cuándo', () => {
    const [item] = itemsDeRegistrados([novedad(LICENCIA)], []);
    expect(item).toMatchObject({
      categoria: 'ausencia',
      cantidad: 5,
      unidad: 'dias',
      vigenciaDesde: '2026-12-21',
      vigenciaHasta: '2026-12-25',
      monto: undefined,
    });
    expect(item.concepto).toContain('Licencia');
  });

  it.each(['borrador', 'pendiente_revision', 'rechazada'] as const)(
    '%s se muestra por autorizar',
    (estado) => {
      expect(itemsDeRegistrados([novedad({ estado })], [])[0].estado).toBe('por-autorizar');
    },
  );

  it('lo anulado no se muestra', () => {
    expect(itemsDeRegistrados([novedad({ estado: 'anulada' })], [])).toEqual([]);
  });

  it('sin el concepto en el catálogo, lo dice', () => {
    expect(itemsDeRegistrados([novedad()], [])[0].concepto).toBe('Concepto no disponible');
  });
});

describe('categoriaDeRegistrado', () => {
  it.each([
    ['tiempo_trabajado_adicional', 'haber', 'haber'],
    ['ausencia_descuento_tiempo', 'descuento', 'ausencia'],
    ['anticipo_descuento_unico', 'descuento', 'descuento'],
    ['retroactivo_reintegro', 'haber', 'haber'],
    ['ajuste_manual_controlado', 'descuento', 'descuento'],
    ['ajuste_manual_controlado', 'ajuste', 'informativo'],
  ] as const)('%s de tipo %s es %s', (categoria, tipoMovimiento, esperado) => {
    expect(categoriaDeRegistrado({ categoria, tipoMovimiento })).toBe(esperado);
  });
});
