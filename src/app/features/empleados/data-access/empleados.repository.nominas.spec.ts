import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { EmpresaActivaService } from '../../../core/services/empresa-activa.service';
import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { EmpleadosRepository } from './empleados.repository';

function crearRepositorio(respuesta: { data: unknown; error: { message: string } | null }) {
  const overlaps = vi.fn().mockResolvedValue(respuesta);
  const from = vi.fn(() => ({ select: vi.fn(() => ({ overlaps })) }));
  TestBed.configureTestingModule({
    providers: [
      EmpleadosRepository,
      { provide: SUPABASE_CLIENT, useValue: { from } },
      { provide: EmpresaActivaService, useValue: {} },
    ],
  });
  return { repository: TestBed.inject(EmpleadosRepository), from, overlaps };
}

describe('EmpleadosRepository.listarNominasDePersonas', () => {
  it('reparte cada segmento entre las personas pedidas e ignora al resto', async () => {
    const { repository, from, overlaps } = crearRepositorio({
      data: [
        { trabajador_ids: [1, 2, 99], nomina_periodo: { periodo: '2026-06', estado: 'calculada' } },
        { trabajador_ids: [2], nomina_periodo: { periodo: '2026-05', estado: 'cerrada' } },
      ],
      error: null,
    });

    const nominas = await repository.listarNominasDePersonas([1, 2, 3]);

    expect(from).toHaveBeenCalledWith('segmento_nomina');
    expect(overlaps).toHaveBeenCalledWith('trabajador_ids', [1, 2, 3]);
    expect([...nominas.entries()]).toEqual([
      [1, [{ periodo: '2026-06', estado: 'calculada' }]],
      [
        2,
        [
          { periodo: '2026-06', estado: 'calculada' },
          { periodo: '2026-05', estado: 'cerrada' },
        ],
      ],
      [3, []],
    ]);
  });

  it('sin personas no consulta la base', async () => {
    const { repository, from } = crearRepositorio({ data: [], error: null });
    expect((await repository.listarNominasDePersonas([])).size).toBe(0);
    expect(from).not.toHaveBeenCalled();
  });

  it('lanza el error en vez de devolver «sin nóminas»', async () => {
    const { repository } = crearRepositorio({ data: null, error: { message: 'timeout' } });
    await expect(repository.listarNominasDePersonas([1])).rejects.toThrow(
      'No fue posible revisar las nóminas de los empleados.',
    );
  });
});
