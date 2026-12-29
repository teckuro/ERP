import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { LiquidacionesPlazosRepository } from './liquidaciones-plazos.repository';

describe('LiquidacionesPlazosRepository', () => {
  const pasos: [string, unknown[]][] = [];
  let respuesta: { data: unknown[] | null; error: unknown };
  let repo: LiquidacionesPlazosRepository;
  const from = vi.fn();

  const consulta: Record<string, unknown> = {
    then: (listo: (valor: unknown) => unknown) => Promise.resolve(respuesta).then(listo),
  };
  for (const paso of ['select', 'eq', 'in', 'is', 'not', 'order', 'range', 'returns']) {
    consulta[paso] = (...args: unknown[]) => {
      pasos.push([paso, args]);
      return consulta;
    };
  }

  beforeEach(() => {
    pasos.length = 0;
    from.mockReset().mockReturnValue(consulta);
    TestBed.configureTestingModule({
      providers: [{ provide: SUPABASE_CLIENT, useValue: { from } }],
    });
    repo = TestBed.inject(LiquidacionesPlazosRepository);
  });

  it('pide las liquidaciones activas de todos los cálculos en una consulta', async () => {
    respuesta = {
      data: [
        {
          id_liquidacion_periodo: 4,
          id_calculo_periodo: 1,
          periodo: '2026-11',
          version: 2,
          total_trabajadores: 3,
        },
      ],
      error: null,
    };
    expect(await repo.listarVigentes([1, 2, 3])).toEqual([
      {
        idLiquidacionPeriodo: 4,
        idCalculoPeriodo: 1,
        periodo: '2026-11',
        version: 2,
        totalTrabajadores: 3,
      },
    ]);
    expect(from).toHaveBeenCalledOnce();
    expect(pasos).toContainEqual(['in', ['id_calculo_periodo', [1, 2, 3]]]);
    expect(pasos).toContainEqual(['eq', ['activo', true]]);
  });

  it('da por enviado solo lo que tiene un envío bien anotado', async () => {
    respuesta = {
      data: [
        {
          id_liquidacion_periodo: 4,
          metadata: { envio: { folio: '10', fecha: '2026-12-10' } },
        },
        { id_liquidacion_periodo: 5, metadata: { envio: { folio: '11' } } },
      ],
      error: null,
    };
    expect(await repo.conEnvioPrevired([4, 5])).toEqual(new Set([4]));
    expect(await repo.conEnvioLibro([4, 5])).toEqual(new Set([4]));
    expect(from.mock.calls).toEqual([['nomina_previred_exportacion'], ['nomina_lre_exportacion']]);
  });

  it('lee el estado de la columna y, si falta, el guardado antes en los datos libres', async () => {
    const fila = {
      id_liquidacion_trabajador: 1,
      id_liquidacion_periodo: 4,
      id_persona: 7,
      id_contrato: 8,
      liquido_pagar: 800,
      fecha_pago: null,
      estado_revision: 'autorizada',
      estado_metadata: 'pago_registrado',
    };
    respuesta = { data: [fila, { ...fila, estado_revision: null }], error: null };
    const sueldos = await repo.listarSinFechaPago([4]);
    expect(sueldos.map((s) => s.estadoRevision)).toEqual(['autorizada', 'pago_registrado']);
    expect(pasos).toContainEqual(['is', ['fecha_pago', null]]);
  });

  it('sin ids no consulta', async () => {
    expect(await repo.listarVigentes([])).toEqual([]);
    expect(await repo.conEnvioLibro([])).toEqual(new Set());
    expect(await repo.listarSueldos([])).toEqual([]);
    expect(await repo.listarVersiones([])).toEqual([]);
    expect(from).not.toHaveBeenCalled();
  });

  it('traduce el error en vez de dar un dato por pendiente', async () => {
    respuesta = { data: null, error: { code: '42501', message: 'permission denied' } };
    for (const pedir of [
      () => repo.listarVigentes([1]),
      () => repo.conEnvioPrevired([1]),
      () => repo.conEnvioLibro([1]),
      () => repo.listarSinFechaPago([1]),
      () => repo.listarSueldos([1]),
      () => repo.listarVersiones(['n1']),
    ]) {
      await expect(pedir()).rejects.not.toThrow('permission denied');
    }
  });
});
