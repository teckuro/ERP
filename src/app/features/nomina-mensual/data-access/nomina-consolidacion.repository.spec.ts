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
  function crear(respuesta: unknown) {
    const rpc = vi.fn().mockResolvedValue(respuesta);
    TestBed.configureTestingModule({
      providers: [{ provide: SUPABASE_CLIENT, useValue: { rpc } }],
    });
    return { repo: TestBed.inject(NominaConsolidacionRepository), rpc };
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

  it('un error de la base no se toma como «sin anticipos»', async () => {
    const { repo } = crear({ data: null, error: { message: 'falla', code: 'XX000' } });
    await expect(repo.listarAnticipos('nom-1')).rejects.toThrow();
  });
});
