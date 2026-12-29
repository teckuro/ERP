import { describe, expect, it } from 'vitest';

import { documentoDePrueba } from '../testing/documento-trabajador.fixture';
import {
  detalleHistorialDocumento,
  filasDocumentos,
  opcionesTipoDocumento,
  tamanoTexto,
} from './documentos-ficha.presenter';

describe('filasDocumentos', () => {
  const fila = (over = {}) => filasDocumentos([documentoDePrueba(over)], '2027-01-05')[0];

  it('dice qué es, cuánto pesa, cuándo se agregó y quién', () => {
    expect(fila()).toMatchObject({
      titulo: 'Contrato de trabajo',
      detalle: 'Indefinido',
      datos: 'PDF de 200 KB, agregado el 04-01-2027 por Rosa Soto',
      vence: null,
    });
    expect(fila({ creadoPor: '' }).datos).toBe('PDF de 200 KB, agregado el 04-01-2027');
  });

  it('vence hoy todavía no es vencido', () => {
    expect(fila({ venceEl: '2027-01-05' }).vence).toEqual({
      texto: 'Vence el 05-01-2027',
      vencido: false,
    });
    expect(fila({ venceEl: '2027-01-04' }).vence).toEqual({
      texto: 'Venció el 04-01-2027',
      vencido: true,
    });
  });
});

it('tamanoTexto usa KB bajo 1 MB y nunca 0', () => {
  expect([10, 300 * 1024, 1024 * 1024, 2.5 * 1024 * 1024].map(tamanoTexto)).toEqual([
    '1 KB',
    '300 KB',
    '1 MB',
    '2,5 MB',
  ]);
});

it('los documentos de salud se ofrecen solo con permiso', () => {
  expect(opcionesTipoDocumento(true).map(({ id }) => id)).toContain('salud');
  expect(opcionesTipoDocumento(false).map(({ id }) => id)).not.toContain('salud');
});

it('el historial nombra el documento, también si no trae detalle', () => {
  expect(detalleHistorialDocumento({ tipo: 'anexo', detalle: 'Marzo' })).toBe(
    'Anexo de contrato: Marzo',
  );
  expect(detalleHistorialDocumento({ tipo: 'salud' })).toBe('Licencia o certificado médico');
  expect(detalleHistorialDocumento(null)).toBe('Otro documento');
});
