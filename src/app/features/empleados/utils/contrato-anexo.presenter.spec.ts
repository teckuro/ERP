import { describe, expect, it } from 'vitest';

import { sinCortar } from '../../../shared/dominio/texto-contrato';
import { anexoEmitidoDePrueba, vistaAnexoDePrueba } from '../testing/contrato-anexo.fixture';
import {
  detalleHistorialAnexo,
  enlaceAnexo,
  estadoAnexo,
  filasAnexo,
  pasosDelAnexo,
  registrarAnexoHasta,
  textoCambio,
} from './contrato-anexo.presenter';

describe('estado de un anexo', () => {
  it('por firmar: atrasado recién cuando ya rige', () => {
    const anexo = anexoEmitidoDePrueba();
    expect(estadoAnexo(anexo, '2027-01-01')).toEqual({
      texto: sinCortar('Por firmar, rige desde el 01-01-2027'),
      tono: 'pendiente',
    });
    expect(estadoAnexo(anexo, '2027-01-02')).toMatchObject({ tono: 'critico' });
  });

  it('firmado, se registra en 15 días hábiles, como informa la Dirección del Trabajo', () => {
    // Del 29 de diciembre: sin fines de semana ni el 1 de enero.
    expect(registrarAnexoHasta('2026-12-29')).toBe('2027-01-20');
    const anexo = anexoEmitidoDePrueba({ rutaFirmado: 'x' });
    expect(estadoAnexo(anexo, '2027-01-20').tono).toBe('pendiente');
    expect(estadoAnexo(anexo, '2027-01-21').tono).toBe('critico');
    expect(estadoAnexo({ ...anexo, registradoEl: '2027-01-05' }, '2028-01-01').tono).toBe('listo');
  });
});

describe('textos de un anexo', () => {
  it('la fila dice qué cambió, en el orden del documento, y lleva al anexo', () => {
    expect(filasAnexo([anexoEmitidoDePrueba()], '2026-12-30')[0]).toMatchObject({
      titulo: 'Anexo N° 2',
      detalle: sinCortar('Cargo o funciones, sueldo base, emitido el 29-12-2026 por Rosa Soto'),
      firmado: false,
      enlace: ['/empleados', 7, 'contrato', 9, 'anexo', 5],
    });
    expect(enlaceAnexo(7, 9)).toEqual(['/empleados', 7, 'contrato', 9, 'anexo']);
  });

  it('los pasos no dan un plazo legal para firmar', () => {
    expect(pasosDelAnexo(anexoEmitidoDePrueba(), '2026-12-30')).toMatchObject({
      papel: 'anexo',
      firmarHasta: null,
      registrarHasta: '2027-01-20',
    });
  });

  it('compara lo firmado con la ficha; sin dato en la ficha no dice nada', () => {
    const { cambios } = vistaAnexoDePrueba();
    expect(textoCambio(cambios, 'sueldo')).toEqual({ antes: '$900.000', ahora: '$950.000' });
    expect(textoCambio([{ tema: 'haberes', antes: 'x', ahora: null }], 'haberes')).toBeNull();
    expect(textoCambio(cambios, 'plazo')).toBeNull();
  });

  it('el historial dice cuál fue', () => {
    expect(detalleHistorialAnexo({ numero: 2 })).toBe('Anexo N° 2');
    expect(detalleHistorialAnexo(null)).toBe('Anexo de contrato');
  });
});
