import { describe, expect, it } from 'vitest';

import { GRUPOS_DOCUMENTO, TIPOS_DOCUMENTO } from '../models/documento-trabajador.model';
import { documentoDePrueba } from '../testing/documento-trabajador.fixture';
import {
  detalleHistorialDocumento,
  filasDocumentos,
  filasHistorico,
  gruposDocumentos,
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

it('agrupa por tema, sin grupos vacíos y conservando el orden', () => {
  const grupos = gruposDocumentos(
    [
      documentoDePrueba({ id: 4, tipo: 'otro' }),
      documentoDePrueba({ id: 3, tipo: 'anexo' }),
      documentoDePrueba({ id: 2, tipo: 'identidad' }),
      documentoDePrueba({ id: 1, tipo: 'contrato' }),
    ],
    '2027-01-05',
  );
  expect(grupos.map(({ titulo, filas }) => [titulo, filas.map(({ id }) => id)])).toEqual([
    ['Contrato', [3, 1]],
    ['Identidad, previsión y estudios', [2]],
    ['Otros', [4]],
  ]);
  expect(gruposDocumentos([], '2027-01-05')).toEqual([]);
});

it('cada tipo de documento va en un grupo y solo uno', () => {
  const enGrupos = GRUPOS_DOCUMENTO.flatMap(({ tipos }) => tipos);
  expect([...enGrupos].sort()).toEqual(Object.keys(TIPOS_DOCUMENTO).sort());
});

it('el histórico dice qué pasó, con qué documento y quién', () => {
  const base = { fecha: '2027-01-04', usuario: 'Rosa Soto' };
  expect(
    filasHistorico([
      { ...base, id: 2, eliminado: true, datos: { tipo: 'salud' }, usuario: '' },
      { ...base, id: 1, eliminado: false, datos: { tipo: 'anexo', detalle: 'Marzo' } },
    ]),
  ).toEqual([
    {
      id: 2,
      fecha: '04-01-2027',
      accion: 'Eliminado',
      documento: 'Licencia o certificado médico',
      usuario: 'Sistema',
    },
    {
      id: 1,
      fecha: '04-01-2027',
      accion: 'Agregado',
      documento: 'Anexo de contrato: Marzo',
      usuario: 'Rosa Soto',
    },
  ]);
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
