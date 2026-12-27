import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { EmpresasRepository } from './empresas.repository';

const REGLAS = { idMutual: 2, tasaAdicional: 1.02, ausencias: 'DIAS_MES' } as const;

describe('EmpresasRepository.actualizarReglasCalculo', () => {
  function crear(respuesta: { data: unknown; error: unknown }) {
    const cadena = {
      eq: vi.fn(() => cadena),
      select: vi.fn(() => cadena),
      single: vi.fn().mockResolvedValue(respuesta),
    };
    const update = vi.fn((_fila: Record<string, unknown>) => cadena);
    TestBed.configureTestingModule({
      providers: [{ provide: SUPABASE_CLIENT, useValue: { from: () => ({ update }) } }],
    });
    return { repository: TestBed.inject(EmpresasRepository), update, cadena };
  }

  it('cambia solo la mutual, la tasa y las ausencias de esa empresa', async () => {
    const { repository, update, cadena } = crear({ data: { id_empresa: 7 }, error: null });
    await repository.actualizarReglasCalculo(7, REGLAS);
    expect(update).toHaveBeenCalledWith({
      aplica_ley_16744: true,
      id_organismo_administrador_ley_16744: 2,
      tasa_adicional_diferenciada: 1.02,
      metodo_descuento_ausencias: 'DIAS_MES',
      updated_at: expect.any(String),
    });
    expect(cadena.eq).toHaveBeenCalledWith('id_empresa', 7);
  });

  it('sin permiso avisa con un mensaje para el usuario', async () => {
    const { repository } = crear({ data: null, error: { code: '42501', message: 'rls' } });
    await expect(repository.actualizarReglasCalculo(7, REGLAS)).rejects.toThrow(/solo consulta/);
  });
});

describe('EmpresasRepository.contarTrabajadores', () => {
  it('cuenta solo los activos de esa empresa, sin traer sus datos', async () => {
    const cadena = {
      select: vi.fn(() => cadena),
      eq: vi.fn(() => cadena),
      then: (listo: (respuesta: unknown) => void) => listo({ count: 12, error: null }),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: SUPABASE_CLIENT, useValue: { from: () => cadena } }],
    });
    await expect(TestBed.inject(EmpresasRepository).contarTrabajadores(7)).resolves.toBe(12);
    expect(cadena.select).toHaveBeenCalledWith('id_persona', { count: 'exact', head: true });
    expect(cadena.eq.mock.calls).toEqual([
      ['id_empresa_registro', 7],
      ['estado', 'ACTIVO'],
    ]);
  });
});
