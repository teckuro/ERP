import { describe, expect, it } from 'vitest';

import { formatRut } from './rut';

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
