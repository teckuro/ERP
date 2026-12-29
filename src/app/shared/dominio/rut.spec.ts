import { describe, expect, it } from 'vitest';

import { formatRut, rutConPuntos } from './rut';

describe('formatRut', () => {
  it('separa los miles y agrega el dígito verificador', () => {
    expect(formatRut('76000000', '0')).toBe('76.000.000-0');
    expect(formatRut('9123456', 'K')).toBe('9.123.456-K');
  });

  it('sin RUT o sin dígito no inventa nada', () => {
    expect(formatRut('', '')).toBe('Sin RUT');
    expect(formatRut('76000000', '')).toBe('76000000');
  });
});

describe('rutConPuntos', () => {
  it('agrega los puntos a un RUT ya unido', () => {
    expect(rutConPuntos('25050001-7')).toBe('25.050.001-7');
    expect(rutConPuntos('25.050.005-k')).toBe('25.050.005-K');
  });

  it('deja igual lo que no es un RUT', () => {
    expect(rutConPuntos('Sin RUT')).toBe('Sin RUT');
    expect(rutConPuntos(null)).toBe('');
  });
});
