import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { PlantillasContratoRepository } from './plantillas-contrato.repository';

describe('PlantillasContratoRepository', () => {
  const rpc = vi.fn();
  let repository: PlantillasContratoRepository;

  beforeEach(() => {
    rpc.mockReset().mockResolvedValue({ data: null, error: null });
    TestBed.configureTestingModule({
      providers: [{ provide: SUPABASE_CLIENT, useValue: { rpc } }],
    });
    repository = TestBed.inject(PlantillasContratoRepository);
  });

  it('entrega lo que manda la base', async () => {
    const data = { exigirRevision: true, plantillas: [] };
    rpc.mockResolvedValue({ data, error: null });
    expect(await repository.listar()).toEqual(data);
    expect(rpc).toHaveBeenCalledWith('contrato_plantilla_listar');
  });

  it('guarda y revisa con la versión que se leyó', async () => {
    const clausula = { clave: 'a', titulo: 'A', texto: 'B', cuando: 'siempre' } as const;
    await repository.guardar('PLAZO_FIJO', 3, [clausula]);
    expect(rpc).toHaveBeenLastCalledWith('contrato_plantilla_guardar', {
      p_tipo: 'PLAZO_FIJO',
      p_version: 3,
      p_clausulas: [clausula],
    });
    await repository.revisar('PLAZO_FIJO', 4, 'Laura Pinto');
    expect(rpc).toHaveBeenLastCalledWith('contrato_plantilla_revisar', {
      p_tipo: 'PLAZO_FIJO',
      p_version: 4,
      p_revisor: 'Laura Pinto',
    });
    await repository.exigirRevision(true);
    expect(rpc).toHaveBeenLastCalledWith('contrato_plantilla_exigir', { p_exigir: true });
  });

  it('muestra el motivo que escribe la base y traduce el resto', async () => {
    rpc.mockResolvedValue({ error: { code: 'P0001', message: 'Otra persona la cambió.' } });
    await expect(repository.guardar('INDEFINIDO', 0, [])).rejects.toThrow('Otra persona');
    rpc.mockResolvedValue({ error: { code: '42501', message: 'denied for table x' } });
    await expect(repository.listar()).rejects.not.toThrow('denied');
  });
});
