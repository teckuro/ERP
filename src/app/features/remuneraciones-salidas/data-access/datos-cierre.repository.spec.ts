import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { SUPABASE_CLIENT } from '../../../core/services/supabase.service';
import { DatosCierreRepository } from './datos-cierre.repository';

type Respuesta = { data: unknown; error: { message: string } | null };

function crear(tablas: Record<string, Respuesta>) {
  const eq = vi.fn();
  const from = vi.fn((tabla: string) => {
    const respuesta = Promise.resolve(tablas[tabla] ?? { data: [], error: null });
    const cadena = {
      select: () => cadena,
      eq: (columna: string, valor: unknown) => {
        eq(tabla, columna, valor);
        return cadena;
      },
      in: () => cadena,
      not: () => cadena,
      order: () => cadena,
      range: () => cadena,
      then: respuesta.then.bind(respuesta),
    };
    return cadena;
  });
  TestBed.configureTestingModule({
    providers: [{ provide: SUPABASE_CLIENT, useValue: { from } }],
  });
  return { repo: TestBed.inject(DatosCierreRepository), eq, from };
}

const ok = (data: unknown): Respuesta => ({ data, error: null });

describe('DatosCierreRepository', () => {
  it('lee la ficha de la nómina con la letra de su tramo y sus condiciones', async () => {
    const { repo, eq } = crear({
      nomina_insumo_trabajador: ok([
        {
          id_persona: 1,
          id_contrato: 10,
          resumen: { afp_nombre: 'Habitat' },
          condiciones: [{ codigo: 'PENSIONADO' }],
          id_tramo_carga: 41,
          cargo: 'Minera',
          tipo_trabajo_pesado: 'PESADO',
        },
        { id_persona: 2, id_contrato: 11, resumen: null, condiciones: null, id_tramo_carga: null },
      ]),
      tramo_carga: ok([{ id_tramo: 41, tramo: 'B' }]),
    });
    const fichas = await repo.leerFichas('nomina-1');
    expect(eq).toHaveBeenCalledWith('nomina_insumo_trabajador', 'id_nomina_periodo', 'nomina-1');
    expect([...fichas.keys()]).toEqual([1]);
    expect(fichas.get(1)).toEqual({
      idPersona: 1,
      idContrato: 10,
      resumen: { afp_nombre: 'Habitat' },
      tramoAsignacionFamiliar: 'B',
      condiciones: new Set(['PENSIONADO']),
      cotizacionesExtra: { cargo: 'Minera', tipoTrabajoPesado: 'PESADO', apv: null },
    });
  });

  it('una nómina sin copia no consulta tramos', async () => {
    const { repo, from } = crear({});
    expect((await repo.leerFichas('nomina-1')).size).toBe(0);
    expect(from).not.toHaveBeenCalledWith('tramo_carga');
  });

  it('si la lectura falla no sigue con la ficha de hoy', async () => {
    const { repo } = crear({
      nomina_insumo_trabajador: { data: null, error: { message: 'permission denied' } },
    });
    await expect(repo.leerFichas('nomina-1')).rejects.toThrow();
  });

  it('entrega como número los parámetros con que se calculó', async () => {
    const { repo } = crear({
      nomina_calculo_parametro: ok([{ clave: 'topeCesantia', valor_numerico: '5500000' }]),
    });
    expect(await repo.leerParametros(7)).toEqual({ topeCesantia: 5_500_000 });
  });
});
