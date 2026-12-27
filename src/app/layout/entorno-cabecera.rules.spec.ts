import { describe, expect, it } from 'vitest';

import { entornoCabecera } from './entorno-cabecera.rules';

describe('entornoCabecera', () => {
  it('en producción y con permiso de guardar no dice nada', () => {
    expect(entornoCabecera(null, false)).toBeNull();
    expect(entornoCabecera('prod-local', false)).toBeNull();
  });

  it('junta la base de pruebas y el perfil de solo consulta en un texto', () => {
    expect(entornoCabecera('dev', false)?.texto).toBe('Base de pruebas');
    expect(entornoCabecera('dev', true)?.texto).toBe('Base de pruebas, solo consulta');
    expect(entornoCabecera(null, true)?.texto).toBe('Solo consulta');
  });

  it('la ayuda dice qué significa cada cosa', () => {
    expect(entornoCabecera('dev', true)?.ayuda).toContain('no afectan a producción');
    expect(entornoCabecera(null, true)?.ayuda).not.toContain('producción');
  });
});
