import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { FiniquitosRepository } from './finiquitos.repository';

describe('FiniquitosRepository', () => {
  const rpc = vi.fn();
  const from = vi.fn();
  let repository: FiniquitosRepository;

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: SUPABASE_CLIENT, useValue: { rpc, from } }],
    });
    repository = TestBed.inject(FiniquitosRepository);
  });

  it('el motivo de negocio de la base se muestra tal cual', async () => {
    rpc.mockResolvedValue({
      error: { code: 'P0001', message: 'Complete las comprobaciones antes de aprobar.' },
    });
    await expect(repository.aprobar(1, 616_667)).rejects.toThrow(
      'Complete las comprobaciones antes de aprobar.',
    );
    expect(rpc).toHaveBeenCalledWith('finiquito_aprobar', {
      p_id: 1,
      p_total_esperado: 616_667,
    });
  });

  it('un error de permiso no muestra el detalle técnico', async () => {
    rpc.mockResolvedValue({
      error: { code: '42501', message: 'permission denied for function finiquito_anular' },
    });
    await expect(repository.anular(1, 'x')).rejects.not.toThrow(/permission denied/);
  });

  it('envía la firma y el pago con sus parámetros', async () => {
    rpc.mockResolvedValue({ error: null });
    await repository.firmar(3, { fecha: '2026-12-20', ante: 'notario', reserva: '', recibe: '' });
    expect(rpc).toHaveBeenLastCalledWith('finiquito_firmar', {
      p_id: 3,
      p_fecha: '2026-12-20',
      p_ante: 'notario',
      p_reserva: undefined,
      p_recibe: null,
    });
    await repository.pagar(3, { fecha: '2026-12-21', forma: 'cheque' });
    expect(rpc).toHaveBeenLastCalledWith('finiquito_pagar', {
      p_id: 3,
      p_fecha: '2026-12-21',
      p_forma: 'cheque',
    });
  });

  it('al crear envía el id del finiquito en null', async () => {
    rpc.mockResolvedValue({ data: { id_finiquito: 9 }, error: null });
    const datos = {
      causal: 4,
      termino: '2026-12-18',
      avisoAnticipado: false,
      fechaPagoPrevista: '2026-12-31',
      saldoVacaciones: 10.5,
      remuneracionVacaciones: 1_000_000,
      remuneracionVacacionesManual: true,
      baseIndemnizacion: null,
      baseManual: false,
      aporteCesantia: 0,
      prestamos: 0,
      otroPago: 0,
      otroPagoGlosa: '',
      idLiquidacion: null,
    };
    await repository.guardar({ id: null, idContrato: 10, datos, totalEsperado: 616_667 });
    const [funcion, parametros] = rpc.mock.calls[0];
    expect(funcion).toBe('finiquito_guardar');
    expect(parametros).toHaveProperty('p_id_finiquito', null);
    expect(parametros.p_datos).toMatchObject({ remuneracion_vacaciones_manual: true });
  });

  it('sin versiones de nómina no consulta liquidaciones', async () => {
    expect(await repository.listarLiquidaciones(10, [])).toEqual([]);
    expect(from).not.toHaveBeenCalled();
  });
});
