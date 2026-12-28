import { describe, expect, it } from 'vitest';

import { erroresFormularioDemo, tokenDeEnlace } from './demo.rules';

const BUENO = {
  nombre: 'Ana Pérez',
  empresa: 'Los Aromos',
  correo: 'ana@empresa.test',
  telefono: '',
  acepta: true,
};

describe('demo.rules', () => {
  it('acepta un formulario completo, con o sin teléfono', () => {
    expect(erroresFormularioDemo(BUENO)).toEqual({});
    expect(erroresFormularioDemo({ ...BUENO, telefono: '+56 9 1234 5678' })).toEqual({});
  });

  it('dice qué falta en cada campo', () => {
    const errores = erroresFormularioDemo({
      nombre: ' ',
      empresa: '',
      correo: 'ana@',
      telefono: 'abc',
      acepta: false,
    });
    expect(Object.keys(errores)).toEqual(['nombre', 'empresa', 'correo', 'telefono', 'acepta']);
  });

  it('solo toma un token completo', () => {
    const token = 'a'.repeat(43);
    expect(tokenDeEnlace(token)).toBe(token);
    for (const malo of [null, '', 'corto', `${token}a`, `${'a'.repeat(42)}/`]) {
      expect(tokenDeEnlace(malo)).toBeNull();
    }
  });
});
