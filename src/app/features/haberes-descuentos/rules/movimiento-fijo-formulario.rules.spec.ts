import { describe, expect, it } from 'vitest';

import type { HaberDescuentoAsignacionListado } from '../models/haber-descuento-asignacion.model';
import {
  asignacionDesdeMovimientoFijo,
  formularioDesdeAsignacion,
  formularioNuevoMovimientoFijo,
  validarMovimientoFijo,
} from './movimiento-fijo-formulario.rules';

const VALIDO = { ...formularioNuevoMovimientoFijo('2026-07-01'), idConcepto: 20, valor: '80.000' };

describe('validarMovimientoFijo', () => {
  it('uno nuevo pide el concepto y el valor', () => {
    expect(Object.keys(validarMovimientoFijo(formularioNuevoMovimientoFijo('2026-07-01')))).toEqual(
      ['idConcepto', 'valor'],
    );
  });

  it.each([
    [{}, {}],
    [{ valor: '0' }, {}],
    [{ valor: '-1' }, { valor: 'No puede ser menor que 0.' }],
    [{ valor: 'abc' }, { valor: 'Escriba solo números.' }],
    [{ tipoValor: 'UF', valor: '0' }, { valor: 'Escriba una cantidad en UF mayor que 0.' }],
    [{ tipoValor: 'UTM', valor: '0,5' }, {}],
    [{ tipoValor: 'PORCENTAJE', valor: '100' }, {}],
    [{ tipoValor: 'PORCENTAJE', valor: '100,1' }, { valor: 'No puede pasar de 100 %.' }],
    [{ periodicidad: 'ANUAL' }, { periodicidad: 'Elija cada cuánto se aplica.' }],
    [{ desde: '' }, { desde: 'Elija desde cuándo se aplica.' }],
    [{ hasta: '2026-07-01' }, {}],
    [{ hasta: '2026-06-30' }, { hasta: 'No puede ser antes de la fecha de inicio.' }],
  ] as const)('con %j', (cambios, errores) => {
    expect(validarMovimientoFijo({ ...VALIDO, ...cambios })).toEqual(errores);
  });
});

describe('asignacionDesdeMovimientoFijo', () => {
  it('guarda el valor solo en la columna de su unidad', () => {
    const pesos = asignacionDesdeMovimientoFijo(VALIDO, 10, 'IMPONIBLE');
    expect(pesos).toMatchObject({
      idPersona: 10,
      idConcepto: 20,
      monto: 80_000,
      porcentaje: null,
      valorMoneda: null,
      tipohaber: 'IMPONIBLE',
      vigenciaFin: null,
      observacion: null,
      estado: true,
    });
    const uf = asignacionDesdeMovimientoFijo(
      { ...VALIDO, tipoValor: 'UF', valor: '1,5' },
      10,
      null,
    );
    expect(uf).toMatchObject({ monto: null, porcentaje: null, valorMoneda: 1.5 });
    const parte = asignacionDesdeMovimientoFijo(
      { ...VALIDO, tipoValor: 'PORCENTAJE', valor: '12,5' },
      10,
      null,
    );
    expect(parte).toMatchObject({ monto: null, porcentaje: 12.5, valorMoneda: null });
  });

  it('abrir y guardar sin tocar nada conserva lo guardado', () => {
    const guardada = {
      idPersona: 10,
      idConcepto: 20,
      idContrato: 100,
      tipoValor: 'UTM',
      monto: null,
      porcentaje: null,
      valorMoneda: 0.25,
      tipohaber: null,
      periodicidad: 'QUINCENAL',
      vigenciaInicio: '2026-05-01',
      vigenciaFin: '2026-12-31',
      observacion: 'Acuerdo ficticio',
      estado: true,
    };
    const formulario = formularioDesdeAsignacion(guardada as HaberDescuentoAsignacionListado);
    expect(validarMovimientoFijo(formulario)).toEqual({});
    expect(asignacionDesdeMovimientoFijo(formulario, 10, null)).toEqual(guardada);
  });
});
