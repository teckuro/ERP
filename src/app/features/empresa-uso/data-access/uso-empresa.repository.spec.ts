import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { UsoEmpresaRepository } from './uso-empresa.repository';

describe('UsoEmpresaRepository', () => {
  const maybeSingle = vi.fn();
  const select = vi.fn(() => ({ maybeSingle }));
  const from = vi.fn(() => ({ select }));
  const rpc = vi.fn();
  let repository: UsoEmpresaRepository;

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: SUPABASE_CLIENT, useValue: { from, rpc } }],
    });
    repository = TestBed.inject(UsoEmpresaRepository);
  });

  it('distingue no haber respondido de responder «No sé» a todo', async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });
    expect(await repository.leer()).toBeNull();
    maybeSingle.mockResolvedValue({ data: { respuestas: {} }, error: null });
    expect(await repository.leer()).toEqual({});
    expect(from).toHaveBeenCalledWith('empresa_uso');
  });

  it('guarda las respuestas por la función de la base', async () => {
    rpc.mockResolvedValue({ error: null });
    await repository.guardar({ honorarios: false });
    expect(rpc).toHaveBeenCalledWith('empresa_uso_guardar', {
      p_respuestas: { honorarios: false },
    });
  });

  it('traduce el rechazo por permisos', async () => {
    rpc.mockResolvedValue({ error: { code: '42501', message: 'permission denied' } });
    await expect(repository.guardar({})).rejects.toThrow();
    await expect(repository.guardar({})).rejects.not.toThrow('permission denied');
  });
});
