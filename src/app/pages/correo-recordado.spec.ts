import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { leerCorreoRecordado, recordarCorreo } from './correo-recordado';

describe('correo recordado', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('guarda solo el correo y vacío lo borra', () => {
    recordarCorreo('rrhh@empresa.cl');
    expect(leerCorreoRecordado()).toBe('rrhh@empresa.cl');
    expect({ ...localStorage }).toEqual({ 'erp-correo-recordado': 'rrhh@empresa.cl' });

    recordarCorreo('');
    expect(leerCorreoRecordado()).toBe('');
    expect(localStorage).toHaveLength(0);
  });

  it('sin almacenamiento no falla', () => {
    const negar = () => {
      throw new Error('bloqueado');
    };
    vi.stubGlobal('localStorage', { getItem: negar, setItem: negar, removeItem: negar });
    expect(() => recordarCorreo('rrhh@empresa.cl')).not.toThrow();
    expect(leerCorreoRecordado()).toBe('');
  });
});
