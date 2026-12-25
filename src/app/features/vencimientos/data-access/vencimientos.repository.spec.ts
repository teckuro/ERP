import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { VencimientosRepository } from './vencimientos.repository';

describe('VencimientosRepository', () => {
  const pasos: [string, unknown[]][] = [];
  let respuesta: { data: unknown[] | null; error: unknown };

  const consulta: Record<string, unknown> = {};
  for (const paso of ['select', 'eq', 'or', 'order', 'range']) {
    consulta[paso] = (...args: unknown[]) => {
      pasos.push([paso, args]);
      return consulta;
    };
  }
  consulta['returns'] = () => Promise.resolve(respuesta);

  beforeEach(() => {
    pasos.length = 0;
    TestBed.configureTestingModule({
      providers: [{ provide: SUPABASE_CLIENT, useValue: { from: vi.fn(() => consulta) } }],
    });
  });

  it('pide solo contratos de trabajo de personas activas desde la fecha', async () => {
    respuesta = {
      data: [
        {
          id_contrato: 1,
          id_persona: 7,
          fecha_termino: '2026-12-31',
          codigo_tipo_contrato: 'PLAZO_FIJO',
          persona: { nombres: 'Ana', apellido_paterno: 'Prueba', apellido_materno: null },
        },
      ],
      error: null,
    };
    const filas = await TestBed.inject(VencimientosRepository).listarContratos('2026-10-11');
    expect(filas[0]).toMatchObject({ nombre: 'Ana Prueba', tipo: 'PLAZO_FIJO', idPersona: 7 });
    expect(pasos).toContainEqual(['eq', ['relacion_laboral', 'CONTRATO']]);
    expect(pasos).toContainEqual(['eq', ['persona.estado', 'ACTIVO']]);
    expect(pasos).toContainEqual(['or', ['fecha_termino.is.null,fecha_termino.gte.2026-10-11']]);
    expect(pasos).toContainEqual(['or', ['estado.is.null,estado.neq.TERMINADO']]);
  });

  it('traduce el error', async () => {
    respuesta = { data: null, error: { code: '42501', message: 'permission denied' } };
    await expect(
      TestBed.inject(VencimientosRepository).listarContratos('2026-10-11'),
    ).rejects.not.toThrow('permission denied');
  });

  it('lee la segunda página', async () => {
    const fila = {
      id_contrato: 1,
      id_persona: 7,
      persona: { nombres: 'Ana', apellido_paterno: 'Prueba', apellido_materno: null },
    };
    const paginas = [Array(1000).fill(fila), [fila]];
    consulta['returns'] = () => Promise.resolve({ data: paginas.shift(), error: null });
    const filas = await TestBed.inject(VencimientosRepository).listarContratos('2026-10-11');
    expect(filas).toHaveLength(1001);
    expect(pasos).toContainEqual(['range', [1000, 1999]]);
    consulta['returns'] = () => Promise.resolve(respuesta);
  });
});
