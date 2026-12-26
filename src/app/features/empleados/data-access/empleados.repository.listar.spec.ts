import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { EmpresaActivaService } from '../../../core/services/empresa-activa.service';
import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { EmpleadosRepository } from './empleados.repository';

describe('EmpleadosRepository.listar', () => {
  it('lee todas las páginas y pide los datos relacionados por bloques', async () => {
    const personas = Array.from({ length: 1001 }, (_, i) => ({
      id_persona: 1001 - i,
      id_contrato: 5001 - i,
    }));
    const bloques: number[] = [];
    const from = vi.fn((tabla: string) => {
      let rango: [number, number] = [0, 999];
      const consulta = {
        select: () => consulta,
        order: () => consulta,
        in: (_: string, ids: number[]) => {
          bloques.push(ids.length);
          return consulta;
        },
        range: (desde: number, hasta: number) => {
          rango = [desde, hasta];
          return consulta;
        },
        then: (listo: (v: unknown) => unknown, fallo: (e: unknown) => unknown) => {
          const data = tabla === 'vw_persona_factores' ? personas : [];
          return Promise.resolve({
            data: data.slice(rango[0], rango[1] + 1),
            error: null,
          }).then(listo, fallo);
        },
      };
      return consulta;
    });
    TestBed.configureTestingModule({
      providers: [
        EmpleadosRepository,
        { provide: SUPABASE_CLIENT, useValue: { from } },
        { provide: EmpresaActivaService, useValue: {} },
      ],
    });

    const empleados = await TestBed.inject(EmpleadosRepository).listar();

    expect(empleados).toHaveLength(1001);
    expect(empleados.at(-1)?.id).toBe(1);
    expect(Math.max(...bloques)).toBeLessThanOrEqual(150);
    expect(bloques.reduce((a, b) => a + b, 0)).toBe(4004); // centro de costo, departamento, moneda y paso del alta
  });
});
