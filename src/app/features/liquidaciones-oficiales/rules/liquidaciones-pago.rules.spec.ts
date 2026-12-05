import { describe, expect, it } from 'vitest';

import type { LiquidacionTrabajador } from '../models/liquidacion-oficial.model';
import type { LiquidacionAccionUiEstado } from './liquidaciones-acciones-ui.rules';
import {
  clasificarSeleccionParaAccion,
  datosPagoSonValidos,
  etiquetaFormaPago,
  mensajeResultadoLote,
  parseFormaPago,
  parseResultadoLoteRevision,
  validarDatosPago,
} from './liquidaciones-pago.rules';

describe('liquidaciones-pago.rules', () => {
  describe('parseFormaPago', () => {
    it('acepta solo las formas del CHECK de la base', () => {
      expect(parseFormaPago('transferencia')).toBe('transferencia');
      expect(parseFormaPago('efectivo')).toBe('efectivo');
      expect(parseFormaPago('cheque')).toBe('cheque');
      expect(parseFormaPago('vale_vista')).toBeNull();
      expect(parseFormaPago(null)).toBeNull();
    });

    it('etiqueta en palabras de RRHH y guion si falta', () => {
      expect(etiquetaFormaPago('transferencia')).toBe('Transferencia');
      expect(etiquetaFormaPago(null)).toBe('—');
    });
  });

  describe('validarDatosPago', () => {
    const hoy = '2026-12-04';

    it('sin datos pide forma y fecha', () => {
      const errores = validarDatosPago({ formaPago: null, fechaPago: null }, hoy);
      expect(errores.formaPago).toBe('Seleccione la forma de pago.');
      expect(errores.fechaPago).toBe('Indique la fecha de pago.');
      expect(datosPagoSonValidos(errores)).toBe(false);
    });

    it('rechaza una fecha futura', () => {
      const errores = validarDatosPago({ formaPago: 'cheque', fechaPago: '2026-12-05' }, hoy);
      expect(errores.fechaPago).toBe('La fecha de pago no puede ser posterior a hoy.');
    });

    it('rechaza un formato que no es ISO', () => {
      const errores = validarDatosPago({ formaPago: 'cheque', fechaPago: '04-12-2026' }, hoy);
      expect(errores.fechaPago).toBe('Indique la fecha de pago.');
    });

    it('acepta hoy y fechas pasadas', () => {
      expect(datosPagoSonValidos(validarDatosPago({ formaPago: 'efectivo', fechaPago: hoy }, hoy))).toBe(true);
      expect(
        datosPagoSonValidos(validarDatosPago({ formaPago: 'transferencia', fechaPago: '2026-11-30' }, hoy)),
      ).toBe(true);
    });
  });

  describe('clasificarSeleccionParaAccion', () => {
    const estados: Record<number, LiquidacionAccionUiEstado> = {
      1: 'pendiente_autorizar',
      2: 'autorizada',
      3: 'pago_registrado',
      4: 'rectificacion_solicitada',
    };
    const filas = [1, 2, 3, 4].map(
      (id) => ({ idLiquidacionTrabajador: id, nombreTrabajador: `T${id}` }) as LiquidacionTrabajador,
    );
    const estadoDe = (fila: LiquidacionTrabajador) => estados[fila.idLiquidacionTrabajador]!;

    it('autorizar solo toma las pendientes y explica el resto', () => {
      const r = clasificarSeleccionParaAccion(filas, estadoDe, 'autorizar');
      expect(r.aplicables.map((f) => f.idLiquidacionTrabajador)).toEqual([1]);
      expect(r.excluidas.map((e) => e.motivo)).toEqual([
        'Ya está autorizada.',
        'Ya está autorizada y tiene el pago registrado.',
        'Tiene una rectificación pendiente: corríjala en la nómina mensual.',
      ]);
    });

    it('registrar pago solo toma las autorizadas', () => {
      const r = clasificarSeleccionParaAccion(filas, estadoDe, 'registrar_pago');
      expect(r.aplicables.map((f) => f.idLiquidacionTrabajador)).toEqual([2]);
      expect(r.excluidas[0]).toEqual({
        idLiquidacionTrabajador: 1,
        nombreTrabajador: 'T1',
        motivo: 'Primero debe autorizarla.',
      });
    });

    it('selección vacía no produce filas', () => {
      expect(clasificarSeleccionParaAccion([], estadoDe, 'autorizar')).toEqual({ aplicables: [], excluidas: [] });
    });
  });

  describe('mensajeResultadoLote', () => {
    it('concuerda en número cuando todo se procesó', () => {
      expect(mensajeResultadoLote('autorizar', 1, 1)).toBe('1 liquidación autorizada.');
      expect(mensajeResultadoLote('autorizar', 3, 3)).toBe('3 liquidaciones autorizadas.');
      expect(mensajeResultadoLote('registrar_pago', 2, 2)).toBe('2 liquidaciones con pago registrado.');
    });

    it('en un resultado parcial usa singular o plural para las no procesadas', () => {
      expect(mensajeResultadoLote('autorizar', 1, 2)).toBe(
        '1 de 2 liquidaciones autorizadas. 1 no cumplía las condiciones.',
      );
      expect(mensajeResultadoLote('registrar_pago', 1, 3, 'Ya tiene el pago registrado.')).toBe(
        '1 de 3 liquidaciones con pago registrado. 2 no cumplían las condiciones: Ya tiene el pago registrado.',
      );
    });
  });

  describe('parseResultadoLoteRevision', () => {
    it('lee aceptadas y rechazadas de la RPC', () => {
      expect(
        parseResultadoLoteRevision({
          aceptadas: [1, '2'],
          rechazadas: [{ id: 3, motivo: 'Transición no válida' }],
        }),
      ).toEqual({ aceptadas: [1, 2], rechazadas: [{ id: 3, motivo: 'Transición no válida' }] });
    });

    it('tolera respuestas vacías o mal formadas', () => {
      expect(parseResultadoLoteRevision(null)).toEqual({ aceptadas: [], rechazadas: [] });
      expect(
        parseResultadoLoteRevision({ aceptadas: 'x', rechazadas: [{ id: 'nope' }, { id: 4 }] }),
      ).toEqual({
        aceptadas: [],
        rechazadas: [{ id: 4, motivo: 'No se pudo actualizar esta liquidación.' }],
      });
    });
  });
});
