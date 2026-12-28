import { describe, expect, it } from 'vitest';

import {
  datosPagoSonValidos,
  etiquetaFormaPago,
  parseFormaPago,
  parseResultadoLoteRevision,
  primerDiaDePago,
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

    it('rechaza un pago anterior a la autorización y acepta el mismo día', () => {
      const validar = (fechaPago: string) =>
        validarDatosPago({ formaPago: 'efectivo', fechaPago }, '2026-12-10', '2026-12-05').fechaPago;
      expect(validar('2026-12-04')).toBe(
        'Se autorizó el 05-12-2026: el pago no puede ser anterior.',
      );
      expect(validar('2026-12-05')).toBeUndefined();
    });

    it('acepta hoy y fechas pasadas', () => {
      expect(datosPagoSonValidos(validarDatosPago({ formaPago: 'efectivo', fechaPago: hoy }, hoy))).toBe(true);
      expect(
        datosPagoSonValidos(validarDatosPago({ formaPago: 'transferencia', fechaPago: '2026-11-30' }, hoy)),
      ).toBe(true);
    });
  });

  describe('primerDiaDePago', () => {
    const autorizada = (registradoEn: unknown) => ({ metadata: { autorizacion: { registradoEn } } });

    it('toma la autorización más reciente', () => {
      expect(
        primerDiaDePago([autorizada('2026-12-05T15:00:00Z'), autorizada('2026-12-03T15:00:00Z')]),
      ).toBe('2026-12-05');
    });

    it('sin autorización guardada o legible no pone límite', () => {
      expect(primerDiaDePago([])).toBeNull();
      expect(primerDiaDePago([{ metadata: {} }, autorizada(null), autorizada('ayer')])).toBeNull();
    });
  });

  it('cuenta el día en Santiago, como la base, aunque el equipo use otra hora', () => {
    // 23:30 del 5 en Santiago; en UTC ya es 6.
    const metadata = { autorizacion: { registradoEn: '2026-12-06T02:30:00Z' } };
    expect(primerDiaDePago([{ metadata }])).toBe('2026-12-05');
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
