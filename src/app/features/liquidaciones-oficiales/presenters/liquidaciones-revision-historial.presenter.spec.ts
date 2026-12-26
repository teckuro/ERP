import { describe, expect, it } from 'vitest';

import type {
  LiquidacionEmision,
  LiquidacionRevisionEvento,
} from '../models/liquidacion-oficial.model';
import { crearLiquidacion } from '../testing/liquidaciones.fixtures';
import { presentarHistorial } from './liquidaciones-revision-historial.presenter';

const evento = (cambios: Partial<LiquidacionRevisionEvento> = {}): LiquidacionRevisionEvento => ({
  idLiquidacionRevisionEvento: 1,
  idLiquidacionTrabajador: 10,
  idLiquidacionPeriodo: 5,
  accion: 'autorizar',
  estadoPrevio: 'pendiente_autorizar',
  estadoNuevo: 'autorizada',
  usuarioId: 'u-1',
  usuarioLabel: 'María RRHH',
  registradoEn: '2026-07-09T12:00:00.000Z',
  metadata: {},
  ...cambios,
});

const emision = (cambios: Partial<LiquidacionEmision> = {}): LiquidacionEmision => ({
  idLiquidacionEmision: 2,
  idLiquidacionTrabajador: 10,
  idLiquidacionPeriodo: 5,
  versionLiquidacion: 1,
  usuarioId: 'u-1',
  usuarioLabel: 'María RRHH',
  canal: 'impresion_navegador',
  emitidoEn: '2026-07-09T13:00:00.000Z',
  metadata: {},
  ...cambios,
});

const trabajadores = [crearLiquidacion()];

describe('presentarHistorial', () => {
  it('une revisión e impresiones, lo más reciente primero', () => {
    const historial = presentarHistorial({
      eventos: [evento()],
      emisiones: [emision()],
      trabajadores,
    });
    expect(historial.map(({ accion, detalle }) => [accion, detalle])).toEqual([
      ['Impresa o guardada en PDF', 'versión 1'],
      ['Autorizada', ''],
    ]);
    expect(historial[0]).toMatchObject({ usuario: 'María RRHH', trabajador: 'Ana Prueba' });
  });

  it('LIQ-PAGO-01: el pago muestra forma y fecha, y tolera que falten', () => {
    const pago = (metadata: Record<string, unknown>) =>
      presentarHistorial({
        eventos: [evento({ accion: 'registrar_pago', metadata })],
        emisiones: [],
        trabajadores,
      })[0].detalle;
    expect(pago({ formaPago: 'transferencia', fechaPago: '2026-11-30' })).toBe(
      'Transferencia, 30-11-2026',
    );
    expect(pago({ formaPago: 'otra', fechaPago: 'x' })).toBe('');
  });

  it('una acción o un trabajador desconocidos no dejan la fila en blanco', () => {
    const [fila] = presentarHistorial({
      eventos: [evento({ accion: 'otra', idLiquidacionTrabajador: 99, usuarioLabel: ' ' })],
      emisiones: [],
      trabajadores,
    });
    expect(fila).toMatchObject({
      accion: 'Cambio registrado',
      trabajador: 'Trabajador no informado',
      usuario: 'Usuario no informado',
    });
  });

  it('usa los datos antiguos de la liquidación solo si no tiene eventos', () => {
    const antiguo = crearLiquidacion({
      metadata: {
        autorizacion: { registradoEn: '2026-05-01T12:00:00.000Z', usuarioNombre: 'Pedro RRHH' },
        pago: { registradoEn: null },
      },
    });
    expect(
      presentarHistorial({ eventos: [], emisiones: [], trabajadores: [antiguo] }).map((m) => [
        m.accion,
        m.usuario,
      ]),
    ).toEqual([['Autorizada', 'Pedro RRHH']]);
    expect(
      presentarHistorial({ eventos: [evento()], emisiones: [], trabajadores: [antiguo] }),
    ).toHaveLength(1);
  });
});
