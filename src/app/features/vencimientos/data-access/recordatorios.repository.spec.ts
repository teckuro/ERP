import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { RecordatoriosRepository } from './recordatorios.repository';

describe('RecordatoriosRepository', () => {
  const rpc = vi.fn();
  let repository: RecordatoriosRepository;

  beforeEach(() => {
    vi.resetAllMocks();
    rpc.mockResolvedValue({ data: 1, error: null });
    TestBed.configureTestingModule({
      providers: [{ provide: SUPABASE_CLIENT, useValue: { rpc } }],
    });
    repository = TestBed.inject(RecordatoriosRepository);
  });

  it('recorta los textos y manda nulo el detalle vacío', async () => {
    await repository.crear({ titulo: ' Revisar ', fecha: '2027-01-05', detalle: '  ' });
    expect(rpc).toHaveBeenCalledWith('recordatorio_crear', {
      p_titulo: 'Revisar',
      p_fecha: '2027-01-05',
      p_detalle: null,
    });
  });

  it('marca y elimina por id', async () => {
    await repository.marcar(3, false);
    await repository.eliminar(3);
    expect(rpc.mock.calls).toEqual([
      ['recordatorio_marcar', { p_id: 3, p_listo: false }],
      ['recordatorio_eliminar', { p_id: 3 }],
    ]);
  });

  it('muestra el motivo de la base', async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { code: 'P0001', message: 'Indique una fecha desde hoy.' },
    });
    await expect(
      repository.crear({ titulo: 'x', fecha: '2020-01-01', detalle: '' }),
    ).rejects.toThrow('Indique una fecha desde hoy.');
  });
});
