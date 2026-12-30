import { describe, expect, it } from 'vitest';

import {
  codigoLegible,
  erroresFormularioDemo,
  erroresVolverDemo,
  tokenDeEnlace,
} from './demo.rules';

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

  it('el código se escribe con o sin guion, en mayúsculas o minúsculas', () => {
    expect(codigoLegible('ABCD2345')).toBe('ABCD-2345');
    for (const codigo of ['ABCD2345', 'abcd-2345', ' ABCD 2345 ']) {
      expect(erroresVolverDemo({ correo: 'ana@empresa.test', clave: codigo })).toEqual({});
    }
    expect(Object.keys(erroresVolverDemo({ correo: 'ana@', clave: 'ABC' }))).toEqual([
      'correo',
      'clave',
    ]);
  });

  it('solo toma un token completo', () => {
    const token = 'a'.repeat(43);
    expect(tokenDeEnlace(token)).toBe(token);
    for (const malo of [null, '', 'corto', `${token}a`, `${'a'.repeat(42)}/`]) {
      expect(tokenDeEnlace(malo)).toBeNull();
    }
  });
});
