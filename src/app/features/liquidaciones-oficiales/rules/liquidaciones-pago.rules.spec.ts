import { describe, expect, it } from 'vitest';

import {
  datosPagoSonValidos,
  etiquetaFormaPago,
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
