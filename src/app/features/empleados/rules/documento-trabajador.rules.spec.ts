import { describe, expect, it } from 'vitest';

import {
  MAX_BYTES_DOCUMENTO,
  formatoPorContenido,
  problemaArchivo,
} from './documento-trabajador.rules';

const bytes = (...valores: number[]) => new Uint8Array(valores);
const texto = (valor: string) => new TextEncoder().encode(valor);

describe('formatoPorContenido', () => {
  it('reconoce PDF, JPG y PNG por sus primeros bytes', () => {
    expect(formatoPorContenido(texto('%PDF-1.7'))).toBe('application/pdf');
    expect(formatoPorContenido(texto('\r\n%PDF-1.4'))).toBe('application/pdf');
    expect(formatoPorContenido(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg');
    expect(formatoPorContenido(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe(
      'image/png',
    );
  });

  it('rechaza lo demás, también vacío o cortado', () => {
    expect(formatoPorContenido(bytes())).toBeNull();
    expect(formatoPorContenido(texto('%PD'))).toBeNull();
    expect(formatoPorContenido(texto('<html><script>'))).toBeNull();
    expect(formatoPorContenido(texto('    ftypheic'))).toBeNull();
  });
});

describe('problemaArchivo', () => {
  it('acepta hasta el máximo exacto', () => {
    expect(problemaArchivo(MAX_BYTES_DOCUMENTO, 'application/pdf')).toBe('');
    expect(problemaArchivo(MAX_BYTES_DOCUMENTO + 1, 'application/pdf')).toContain('10 MB');
  });

  it('dice qué corregir si está vacío o no es un formato aceptado', () => {
    expect(problemaArchivo(0, null)).toContain('vacío');
    expect(problemaArchivo(10, null)).toBe('Elija un archivo PDF, JPG o PNG.');
  });
});
