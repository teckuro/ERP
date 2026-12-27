import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { LicenciasMedicasRepository } from './licencias-medicas.repository';

describe('LicenciasMedicasRepository.listar', () => {
  it('con «terminaDesde» filtra en la base y lee la segunda página', async () => {
    const fila = (id: number) => ({ id_licencia: id, persona: null });
    const paginas = [Array.from({ length: 1000 }, (_, i) => fila(i + 1)), [fila(1001)]];
    const consulta = {
      select: vi.fn(() => consulta),
      gte: vi.fn(() => consulta),
      order: vi.fn(() => consulta),
      range: vi.fn(() => Promise.resolve({ data: paginas.shift(), error: null })),
    };
    const rpc = vi.fn();
    TestBed.configureTestingModule({
      providers: [{ provide: SUPABASE_CLIENT, useValue: { from: () => consulta, rpc } }],
    });

    const licencias = await TestBed.inject(LicenciasMedicasRepository).listar({
      terminaDesde: '2025-12-25',
    });

    expect(licencias).toHaveLength(1001);
    expect(consulta.gte).toHaveBeenCalledWith('fecha_termino', '2025-12-25');
    expect(consulta.order).toHaveBeenCalledWith('id_licencia', { ascending: false });
    expect(rpc).not.toHaveBeenCalled();
  });
});
