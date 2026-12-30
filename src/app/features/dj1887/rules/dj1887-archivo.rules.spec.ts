import { describe, expect, it } from 'vitest';

import {
  calcular,
  crearDeclaracion,
  crearFiniquito,
  crearLiquidacion,
} from '../testing/dj1887.fixtures';
import { generarArchivoDj1887, puedeDescargarDj } from './dj1887-archivo.rules';

describe('archivo de la DJ 1887', () => {
  it('una línea por persona: RUT, montos, meses, certificado y renta de cada mes', () => {
    const archivo = generarArchivoDj1887(
      crearDeclaracion([crearLiquidacion(), crearLiquidacion({ periodo: '2026-03' })]),
    );
    const campos = archivo.replace('\r\n', '').split(';');

    expect(archivo.endsWith('\r\n')).toBe(true);
    expect(campos).toHaveLength(33);
    // Enero 5,0 % y marzo 4,6 %.
    expect(campos.slice(0, 8)).toEqual([
      '11111111',
      '1',
      '2620000',
      '41920',
      '0',
      '104800',
      '0',
      '0',
    ]);
    expect(campos.slice(8, 20)).toEqual(['C', '', 'C', ...Array(9).fill('')]);
    expect(campos[20]).toBe('1');
    expect(campos.slice(21)).toEqual(['1250000', '0', '1250000', ...Array(9).fill('0')]);
    expect(archivo).toMatch(/^[\x20-\x7e\r\n]+$/);
  });

  it('zona extrema: C9 actualizado y cada mes suma la renta neta más la rebaja', () => {
    const archivo = generarArchivoDj1887(
      crearDeclaracion([crearLiquidacion({ rebajaZona: 400_000 })]),
    );
    const campos = archivo.trim().split(';');

    expect(campos[2]).toBe('1312500');
    expect(campos[7]).toBe('420000');
    expect(campos[21]).toBe('1650000');
  });

  it('no se descarga vacío, sin declaración ni con alguien por corregir', () => {
    expect(puedeDescargarDj(null)).toBe(false);
    expect(puedeDescargarDj(crearDeclaracion([]))).toBe(false);
    expect(puedeDescargarDj(crearDeclaracion([crearLiquidacion({ rut: null })]))).toBe(false);
    expect(puedeDescargarDj(crearDeclaracion())).toBe(true);
  });

  it('quien no tiene montos no va en el archivo', () => {
    const declaracion = {
      ...crearDeclaracion([]),
      ...calcular([], [crearFiniquito({ pagado: false })]),
    };
    expect(generarArchivoDj1887(declaracion)).toBe('');
    expect(puedeDescargarDj(declaracion)).toBe(false);
  });
});
