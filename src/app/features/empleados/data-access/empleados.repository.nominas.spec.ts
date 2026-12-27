import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { EmpresaActivaService } from '../../../core/services/empresa-activa.service';
import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { EmpleadosRepository } from './empleados.repository';

function crearRepositorio(respuesta: { data: unknown; error: { message: string } | null }) {
  const rpc = vi.fn().mockResolvedValue(respuesta);
  TestBed.configureTestingModule({
    providers: [
      EmpleadosRepository,
      { provide: SUPABASE_CLIENT, useValue: { rpc } },
      { provide: EmpresaActivaService, useValue: {} },
    ],
  });
  return { repository: TestBed.inject(EmpleadosRepository), rpc };
}

describe('EmpleadosRepository.listarNominasDePersonas', () => {
  it('reparte las nóminas sin cerrar entre las personas pedidas', async () => {
    const { repository, rpc } = crearRepositorio({
      data: [
        { id_persona: 1, periodo: '2026-06', estado: 'calculada' },
        { id_persona: 2, periodo: '2026-06', estado: 'calculada' },
        { id_persona: 2, periodo: '2026-07', estado: 'borrador' },
      ],
      error: null,
    });

    const nominas = await repository.listarNominasDePersonas([1, 2, 3]);

    expect(rpc).toHaveBeenCalledWith('nominas_abiertas_de_personas', { p_ids: [1, 2, 3] });
    expect([...nominas.entries()]).toEqual([
      [1, [{ periodo: '2026-06', estado: 'calculada' }]],
      [
        2,
        [
          { periodo: '2026-06', estado: 'calculada' },
          { periodo: '2026-07', estado: 'borrador' },
        ],
      ],
      [3, []],
    ]);
  });

  it('sin personas no consulta la base', async () => {
    const { repository, rpc } = crearRepositorio({ data: [], error: null });
    expect((await repository.listarNominasDePersonas([])).size).toBe(0);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('lanza el error en vez de devolver «sin nóminas»', async () => {
    const { repository } = crearRepositorio({ data: null, error: { message: 'timeout' } });
    await expect(repository.listarNominasDePersonas([1])).rejects.toThrow(
      'No fue posible revisar las nóminas de los empleados.',
    );
  });
});
