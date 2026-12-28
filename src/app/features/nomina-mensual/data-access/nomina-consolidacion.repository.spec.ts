import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';

import { parseResultadoAplicarConsolidaciones, rowToNominaConsolidacion } from '../mappers/nomina-consolidacion.mapper';
import { NominaConsolidacionRepository } from './nomina-consolidacion.repository';

describe('nomina-consolidacion.mapper', () => {
  it('mapea fila de consolidación', () => {
    const row = rowToNominaConsolidacion({
      id: 'c1',
      id_empresa: 1,
      id_nomina_origen: 'o1',
      id_nomina_destino: 'd1',
      tipo: 'anticipo',
      estado: 'pendiente',
      monto_pagado: 500000,
      metadata: { version_calculo: 1 },
      created_at: '2026-06-01',
      updated_at: '2026-06-01',
    });
    expect(row.tipo).toBe('anticipo');
    expect(row.montoPagado).toBe(500000);
  });

  it('parsea resultado de aplicar consolidaciones', () => {
    const r = parseResultadoAplicarConsolidaciones({
      aplicadas: 2,
      total_anticipos: 100,
      total_extraordinarias: 50,
    });
    expect(r.aplicadas).toBe(2);
    expect(r.totalAnticipos).toBe(100);
  });
});

describe('NominaConsolidacionRepository.listarAnticipos', () => {
  function crear(...respuestas: unknown[]) {
    const range = vi.fn();
    for (const respuesta of respuestas) range.mockResolvedValueOnce(respuesta);
    const order = vi.fn(() => ({ range }));
    const rpc = vi.fn(() => ({ order }));
    TestBed.configureTestingModule({
      providers: [{ provide: SUPABASE_CLIENT, useValue: { rpc } }],
    });
    return { repo: TestBed.inject(NominaConsolidacionRepository), rpc, order, range };
  }

  it('devuelve los montos por persona', async () => {
    const { repo, rpc } = crear({
      data: [{ id_persona: 10, monto: '400000', sin_pago: '0', por_cerrar: '0' }],
      error: null,
    });
    expect(await repo.listarAnticipos('nom-1')).toEqual(
      new Map([[10, { monto: 400000, sinPago: 0, porCerrar: 0 }]]),
    );
    expect(rpc).toHaveBeenCalledWith('listar_anticipos_nomina', { p_id_nomina: 'nom-1' });
  });

  it('lee todas las páginas cuando hay más de 1.000 anticipos', async () => {
    const filas = Array.from({ length: 1001 }, (_, i) => ({
      id_persona: i + 1,
      monto: 1000,
      sin_pago: 0,
      por_cerrar: 0,
    }));
    const { repo, order, range } = crear(
      { data: filas.slice(0, 1000), error: null },
      { data: filas.slice(1000), error: null },
    );
    const anticipos = await repo.listarAnticipos('nom-1');
    expect(anticipos.size).toBe(1001);
    expect(anticipos.get(1001)?.monto).toBe(1000);
    expect(order).toHaveBeenCalledWith('id_persona');
    expect(range.mock.calls).toEqual([
      [0, 999],
      [1000, 1999],
    ]);
  });

  it('un error en la segunda página no devuelve una lista incompleta', async () => {
    const primera = Array.from({ length: 1000 }, (_, i) => ({
      id_persona: i + 1,
      monto: 1000,
      sin_pago: 0,
      por_cerrar: 0,
    }));
    const { repo } = crear(
      { data: primera, error: null },
      { data: null, error: { message: 'falla', code: 'XX000' } },
    );
    await expect(repo.listarAnticipos('nom-1')).rejects.toThrow();
  });

  it('un error de la base no se toma como «sin anticipos»', async () => {
    const { repo } = crear({ data: null, error: { message: 'falla', code: 'XX000' } });
    await expect(repo.listarAnticipos('nom-1')).rejects.toThrow();
  });
});
