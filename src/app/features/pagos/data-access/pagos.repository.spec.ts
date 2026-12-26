import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { PagosRepository } from './pagos.repository';

describe('PagosRepository', () => {
  const rpc = vi.fn();
  const from = vi.fn();
  let repository: PagosRepository;

  /** Respuesta de un RPC paginado. */
  const paginado = (respuesta: { data: unknown; error: unknown }) => {
    const consulta = {
      order: () => consulta,
      range: () => consulta,
      returns: () => Promise.resolve(respuesta),
    };
    return consulta;
  };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: SUPABASE_CLIENT, useValue: { rpc, from } }],
    });
    repository = TestBed.inject(PagosRepository);
  });

  it('crea el archivo con los parámetros del contrato', async () => {
    rpc.mockResolvedValue({ data: 8, error: null });
    const id = await repository.crearArchivo({
      idCuenta: 5,
      fecha: '2026-12-30',
      glosa: 'Sueldos diciembre',
      origenes: [{ origen: 'liquidacion', id: 1 }],
      total: 850_000,
    });
    expect(id).toBe(8);
    expect(rpc).toHaveBeenCalledWith('pago_archivo_crear', {
      p_id_cuenta: 5,
      p_fecha: '2026-12-30',
      p_glosa: 'Sueldos diciembre',
      p_origenes: [{ origen: 'liquidacion', id: 1 }],
      p_total_esperado: 850_000,
    });
  });

  it('envía los rechazos con su motivo', async () => {
    rpc.mockResolvedValue({ error: null });
    await repository.registrarResultado(3, [{ idDetalle: 11, motivo: 'Cuenta bloqueada' }]);
    expect(rpc).toHaveBeenCalledWith('pago_archivo_resultado', {
      p_id: 3,
      p_rechazados: [{ id_detalle: 11, motivo: 'Cuenta bloqueada' }],
    });
  });

  it('deja el motivo de negocio de la base', async () => {
    rpc.mockResolvedValue({
      error: { code: 'P0001', message: 'Hay pagos que cambiaron. Actualice la lista.' },
    });
    await expect(repository.anular(3)).rejects.toThrow('Hay pagos que cambiaron');
  });

  it('traduce la falta de permiso', async () => {
    rpc.mockReturnValue(
      paginado({ data: null, error: { code: '42501', message: 'permission denied' } }),
    );
    await expect(repository.contenido(3)).rejects.toThrow(/solo consulta/i);
  });

  it('busca las liquidaciones vigentes de nóminas que aún no se liquidan otra vez', async () => {
    const consulta = {
      ...paginado({ data: [{ id_liquidacion_trabajador: 9 }], error: null }),
      select: () => consulta,
      eq: vi.fn(() => consulta),
      not: vi.fn(() => consulta),
      order: () => consulta,
      range: () => consulta,
    };
    from.mockReturnValue(consulta);
    await expect(repository.listarEnCorreccion()).resolves.toEqual([9]);
    expect(consulta.eq).toHaveBeenCalledWith('nomina_liquidacion_periodo.activo', true);
    expect(consulta.not).toHaveBeenCalledWith(
      'nomina_liquidacion_periodo.nomina_periodo.estado',
      'in',
      '(liquidada,cerrada,anulada)',
    );
  });

  it('solo ofrece tipos de cuenta activos', async () => {
    const eq = vi.fn(() => ({ order: () => Promise.resolve({ data: [], error: null }) }));
    from.mockReturnValue({ select: () => ({ eq }) });
    await repository.listarTiposCuenta();
    expect(from).toHaveBeenCalledWith('tipo_cuenta_bancaria');
    expect(eq).toHaveBeenCalledWith('activo', true);
  });

  it('si falla la lista de pendientes no la muestra vacía', async () => {
    rpc.mockReturnValue(paginado({ data: null, error: { message: 'Failed to fetch' } }));
    await expect(repository.listarPendientes()).rejects.toThrow();
  });
});
