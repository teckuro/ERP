import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { EmpresaActivaService } from '../../../core/services/empresa-activa.service';
import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { EmpleadosRepository } from './empleados.repository';

type Respuesta = { data: unknown[] | null; error: { message: string } | null };

function crear(respuestas: Record<string, Respuesta>) {
  const borrados: string[] = [];
  const from = (tabla: string) => ({
    delete: () => ({
      eq: (columna: string, id: number) => ({
        select: async () => {
          borrados.push(`${tabla}.${columna}=${id}`);
          return respuestas[tabla];
        },
      }),
    }),
  });
  TestBed.configureTestingModule({
    providers: [
      EmpleadosRepository,
      { provide: SUPABASE_CLIENT, useValue: { from } },
      { provide: EmpresaActivaService, useValue: {} },
    ],
  });
  return { repository: TestBed.inject(EmpleadosRepository), borrados };
}

const BORRADA: Respuesta = { data: [{}], error: null };

describe('EmpleadosRepository.rollbackCreacion (EMP-ALTA-01)', () => {
  it('borra el contrato y después la persona', async () => {
    const { repository, borrados } = crear({ contrato: BORRADA, persona: BORRADA });

    expect(await repository.rollbackCreacion(20, 10)).toBe(true);
    expect(borrados).toEqual(['contrato.id_contrato=20', 'persona.id_persona=10']);
  });

  it('sin contrato creado borra solo la persona', async () => {
    const { repository, borrados } = crear({ persona: BORRADA });

    expect(await repository.rollbackCreacion(null, 10)).toBe(true);
    expect(borrados).toEqual(['persona.id_persona=10']);
  });

  it('si no se creó nada no hay nada que deshacer', async () => {
    const { repository, borrados } = crear({});

    expect(await repository.rollbackCreacion(null, null)).toBe(true);
    expect(borrados).toEqual([]);
  });

  it('avisa si la base devuelve error', async () => {
    const { repository } = crear({
      contrato: { data: null, error: { message: 'violates foreign key' } },
    });

    expect(await repository.rollbackCreacion(20, 10)).toBe(false);
  });

  it('avisa si RLS no borró ninguna fila', async () => {
    const { repository } = crear({ contrato: BORRADA, persona: { data: [], error: null } });

    expect(await repository.rollbackCreacion(20, 10)).toBe(false);
  });
});
