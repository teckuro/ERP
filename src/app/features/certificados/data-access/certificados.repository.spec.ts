import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { CertificadosRepository } from './certificados.repository';

describe('CertificadosRepository', () => {
  const rpc = vi.fn();
  let repository: CertificadosRepository;

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: SUPABASE_CLIENT, useValue: { rpc } }],
    });
    repository = TestBed.inject(CertificadosRepository);
  });

  it('envía los días solo en el de vacaciones y el destino vacío como nulo', async () => {
    rpc.mockResolvedValue({ data: 5, error: null });
    await repository.emitir({ idContrato: 1, tipo: 'antiguedad', destino: '  ', dias: 9 });
    expect(rpc).toHaveBeenLastCalledWith('certificado_emitir', {
      p_id_contrato: 1,
      p_tipo: 'antiguedad',
      p_destino: null,
      p_dias_vacaciones: null,
    });
    await repository.emitir({ idContrato: 1, tipo: 'vacaciones', destino: ' Visa ', dias: 9 });
    expect(rpc.mock.lastCall?.[1]).toMatchObject({ p_destino: 'Visa', p_dias_vacaciones: 9 });
  });

  it('muestra el motivo que escribe la base', async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { code: 'P0001', message: 'Aún no tiene sueldos pagados.' },
    });
    await expect(
      repository.emitir({ idContrato: 1, tipo: 'renta', destino: '', dias: null }),
    ).rejects.toThrow('Aún no tiene sueldos pagados.');
  });

  it('traduce un error de permisos', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'denied for table x' } });
    await expect(
      repository.emitir({ idContrato: 1, tipo: 'antiguedad', destino: '', dias: null }),
    ).rejects.not.toThrow('denied');
  });
});
