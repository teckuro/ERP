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

  const contrato = {
    idContrato: 10,
    idPersona: 7,
    inicio: '2026-03-15',
    fechaTermino: null as string | null,
  };

  it('sin versiones de nómina no consulta liquidaciones', async () => {
    expect(await repository.listarLiquidaciones(contrato, [])).toEqual([]);
    expect(from).not.toHaveBeenCalled();
  });

  /** Una fila por mes; el id de la liquidación identifica el caso. */
  function simularLiquidaciones(filas: [number, number, number | null][]) {
    const eq = vi.fn().mockReturnValue({
      in: vi.fn().mockResolvedValue({
        data: filas.map(([id, periodo, idContrato]) => ({
          id_liquidacion_trabajador: id,
          id_liquidacion_periodo: periodo,
          id_contrato: idContrato,
          id_persona: 7,
          nombre_trabajador: 'Persona Ficticia',
          dias_trabajados: 30,
          liquido_pagar: 500_000,
          fecha_pago: null,
          estado_revision: 'autorizada',
        })),
        error: null,
      }),
    });
    const conceptos = {
      select: () => conceptos,
      in: () => conceptos,
      order: () => conceptos,
      range: () => Promise.resolve({ data: [], error: null }),
    };
    from.mockImplementation((tabla: string) =>
      tabla === 'nomina_liquidacion_trabajador' ? { select: () => ({ eq }) } : conceptos,
    );
    return eq;
  }

  const versiones = ['2026-02', '2026-03', '2026-04', '2026-05'].map((periodo, i) => ({
    idLiquidacionPeriodo: i + 2,
    periodo,
  }));
  const ids = async (fechaTermino: string | null) =>
    (await repository.listarLiquidaciones({ ...contrato, fechaTermino }, versiones)).map(
      (l) => l.idLiquidacionTrabajador,
    );

  it('busca por persona e incluye las que no tienen contrato desde el mes de inicio', async () => {
    const eq = simularLiquidaciones([
      [1, 2, null],
      [2, 3, null],
      [3, 4, 10],
      [4, 4, 99],
      [5, 5, null],
    ]);
    expect(await ids(null)).toEqual([2, 3, 5]);
    expect(eq).toHaveBeenCalledWith('id_persona', 7);
  });

  it('con término, las sin contrato llegan hasta ese mes', async () => {
    simularLiquidaciones([
      [2, 3, null],
      [3, 4, null],
      [5, 5, null],
      [6, 5, 10],
    ]);
    expect(await ids('2026-04-01')).toEqual([2, 3, 6]);
  });

  it('el error al leerlas se traduce', async () => {
    from.mockReturnValue({
      select: () => ({
        eq: () => ({
          in: () => Promise.resolve({ data: null, error: { code: '42501', message: 'denied' } }),
        }),
      }),
    });
    await expect(repository.listarLiquidaciones(contrato, versiones)).rejects.not.toThrow(/denied/);
  });
});
