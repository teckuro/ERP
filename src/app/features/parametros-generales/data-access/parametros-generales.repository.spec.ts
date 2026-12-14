import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import type { ParametroGeneralUpsert } from '../models/parametro-general.model';
import { ParametrosGeneralesRepository } from './parametros-generales.repository';

type Respuesta = { data: { periodo: string | null }[] | null; error: unknown };

/** Cliente falso: cada `from(tabla).select().not()` queda pendiente hasta que el test lo resuelva. */
function crearClienteDiferido() {
  const pendientes = new Map<string, (r: Respuesta) => void>();
  const from = vi.fn((tabla: string) => ({
    select: () => ({
      not: () => new Promise<Respuesta>((resolve) => pendientes.set(tabla, resolve)),
    }),
  }));
  return { cliente: { from }, from, pendientes };
}

function crearRepositorio(cliente: unknown): ParametrosGeneralesRepository {
  TestBed.configureTestingModule({
    providers: [ParametrosGeneralesRepository, { provide: SUPABASE_CLIENT, useValue: cliente }],
  });
  return TestBed.inject(ParametrosGeneralesRepository);
}

describe('ParametrosGeneralesRepository.listarPeriodosConDatosMensuales', () => {
  it('consulta las cinco tablas en paralelo y une los periodos sin duplicados, del más reciente', async () => {
    const { cliente, from, pendientes } = crearClienteDiferido();
    const repository = crearRepositorio(cliente);

    const promesa = repository.listarPeriodosConDatosMensuales();

    // Las cinco consultas salen antes de que se resuelva ninguna.
    expect(from).toHaveBeenCalledTimes(5);
    expect([...pendientes.keys()].sort()).toEqual([
      'ley_16744_parametros',
      'parametros_generales',
      'tabla_impuesto_unico',
      'tramo_carga',
      'tramo_impuesto',
    ]);

    pendientes.get('parametros_generales')!({ data: [{ periodo: '2026-10-01' }], error: null });
    pendientes.get('tramo_carga')!({ data: [{ periodo: '2026-11-01' }, { periodo: '2026-10-01' }], error: null });
    pendientes.get('tramo_impuesto')!({ data: [{ periodo: 'basura' }, { periodo: null }], error: null });
    pendientes.get('tabla_impuesto_unico')!({ data: null, error: null });
    pendientes.get('ley_16744_parametros')!({ data: [{ periodo: '2025-12-01' }], error: null });

    await expect(promesa).resolves.toEqual(['2026-11', '2026-10', '2025-12']);
  });

  it('lanza un error para el usuario si alguna consulta falla', async () => {
    const { cliente, pendientes } = crearClienteDiferido();
    const repository = crearRepositorio(cliente);

    const promesa = repository.listarPeriodosConDatosMensuales();
    for (const [tabla, resolver] of pendientes) {
      resolver(
        tabla === 'tramo_carga'
          ? { data: null, error: { message: 'JWT expired' } }
          : { data: [], error: null },
      );
    }

    await expect(promesa).rejects.toThrow(/sesión expiró/i);
  });
});

describe('ParametrosGeneralesRepository · sueldos mínimos por tramo de edad', () => {
  it('guarda como SUELDO_MINIMO_18_65 el de 18 a 65, no el de menores y mayores', async () => {
    const upsert = vi.fn().mockResolvedValue({ error: null });
    const borrado = { eq: () => borrado, in: () => Promise.resolve({ error: null }) };
    const repository = crearRepositorio({ from: () => ({ delete: () => borrado, upsert }) });

    await repository['guardarParametrosLegales'](
      {
        periodo: '2026-07',
        sueldoMinimo: 553553,
        sueldoMinimo18a65: 553553,
        sueldoMinimoMenor18Mayor65: 412938,
      } as ParametroGeneralUpsert,
      '2026-07-01',
    );

    const filas = upsert.mock.calls[0][0] as { nombre: string; valor_entero: number | null }[];
    expect(filas.find((fila) => fila.nombre === 'SUELDO_MINIMO_18_65')?.valor_entero).toBe(553553);
  });

  it('no completa el tramo de menores y mayores con el de 18 a 65 cuando falta', () => {
    const repository = crearRepositorio({});

    const modelo = repository['toModel']({
      periodo: '2026-07',
      sueldo_minimo18_65: 553553,
      sueldo_minimo_menor18_mayor65: null,
    } as Parameters<ParametrosGeneralesRepository['toModel']>[0]);

    expect(modelo.sueldoMinimo18a65).toBe(553553);
    expect(modelo.sueldoMinimoMenor18Mayor65).toBeNull();
  });
});
