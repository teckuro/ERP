import { Injectable } from '@angular/core';

import { lanzarErrorSupabaseRepositorio } from '../../../core/errors/erp-supabase-user-message';
import { injectSupabase } from '../../../core/services/supabase.service';
import { leerTodasLasFilas } from '../../../shared/dominio/paginacion';
import type { ParametroGeneral } from '../../parametros-generales/models/parametro-general.model';
import type { CargasFicha } from '../rules/cargas-familiares.rules';
import type { ApvFicha, FichaCongelada } from '../rules/ficha-congelada.rules';

interface InsumoRow {
  id_persona: number;
  id_contrato: number | null;
  resumen: Record<string, unknown> | null;
  condiciones: { codigo?: string | null }[] | null;
  id_tramo_carga: number | null;
  cargas_maternales?: number | null;
  cargas_invalidas?: number | null;
  indefinido_desde?: string | null;
  cargo?: string | null;
  tipo_trabajo_pesado?: string | null;
  apv?: ApvFicha | null;
}

/** Ficha y parámetros con que se calculó la nómina que se declara. Solo lectura. */
@Injectable({ providedIn: 'root' })
export class DatosCierreRepository {
  private readonly supabase = injectSupabase();

  /** Vacío si la nómina es anterior a guardar la copia de la ficha. */
  async leerFichas(idNominaPeriodo: string): Promise<Map<number, FichaCongelada>> {
    const { data, error } = await leerTodasLasFilas((desde, hasta) =>
      this.supabase
        .from('nomina_insumo_trabajador')
        .select(
          'id_persona, id_contrato, resumen:datos->resumen, condiciones:datos->condiciones, id_tramo_carga:datos->persona->id_tramo_carga, cargas_maternales:datos->persona->cargas_maternales, cargas_invalidas:datos->persona->cargas_invalidas, indefinido_desde:datos->contrato->>indefinido_desde, cargo:datos->contrato->>cargo, tipo_trabajo_pesado:datos->contrato->>tipo_trabajo_pesado, apv:datos->apv',
        )
        .eq('id_nomina_periodo', idNominaPeriodo)
        .order('id_persona', { ascending: true })
        .range(desde, hasta),
    );
    if (error) lanzarErrorSupabaseRepositorio(error, 'leer la ficha usada en la nómina');
    const filas = data as unknown as InsumoRow[];
    const letras = await this.leerTramos(
      filas.flatMap((f) => (f.id_tramo_carga == null ? [] : [f.id_tramo_carga])),
    );
    return new Map(
      filas.flatMap((fila): [number, FichaCongelada][] =>
        fila.resumen == null
          ? []
          : [
              [
                fila.id_persona,
                {
                  idPersona: fila.id_persona,
                  idContrato: fila.id_contrato,
                  resumen: fila.resumen,
                  tramoAsignacionFamiliar:
                    fila.id_tramo_carga == null ? null : (letras.get(fila.id_tramo_carga) ?? null),
                  cargasMaternales: fila.cargas_maternales ?? 0,
                  cargasInvalidas: fila.cargas_invalidas ?? 0,
                  condiciones: new Set(
                    (fila.condiciones ?? []).flatMap((c) => (c.codigo ? [c.codigo] : [])),
                  ),
                  cotizacionesExtra: {
                    cargo: fila.cargo ?? null,
                    tipoTrabajoPesado: fila.tipo_trabajo_pesado ?? null,
                    indefinidoDesde: fila.indefinido_desde ?? null,
                    apv: fila.apv ?? null,
                  },
                },
              ],
            ],
      ),
    );
  }

  /** Letra (A a D) de cada tramo de asignación familiar. */
  async leerTramos(idsTramo: readonly number[]): Promise<Map<number, string>> {
    if (idsTramo.length === 0) return new Map();
    const { data, error } = await this.supabase
      .from('tramo_carga')
      .select('id_tramo, tramo')
      .in('id_tramo', [...new Set(idsTramo)]);
    if (error) lanzarErrorSupabaseRepositorio(error, 'leer los tramos de asignación familiar');
    return new Map((data ?? []).map((t) => [t.id_tramo, String(t.tramo ?? '').trim()]));
  }

  /** Tramo y tipos de carga de la ficha de hoy, para las nóminas sin copia. */
  async leerCargasPorPersona(idsPersona: readonly number[]): Promise<Map<number, CargasFicha>> {
    if (idsPersona.length === 0) return new Map();
    const { data, error } = await this.supabase
      .from('persona')
      .select('id_persona, id_tramo_carga, cargas_maternales, cargas_invalidas')
      .in('id_persona', [...new Set(idsPersona)]);
    if (error) lanzarErrorSupabaseRepositorio(error, 'leer el tramo de asignación familiar');
    const filas = data ?? [];
    const letras = await this.leerTramos(
      filas.flatMap((f) => (f.id_tramo_carga == null ? [] : [f.id_tramo_carga])),
    );
    return new Map(
      filas.map((f): [number, CargasFicha] => [
        f.id_persona,
        {
          tramoAsignacionFamiliar: letras.get(f.id_tramo_carga ?? 0) || null,
          cargasMaternales: f.cargas_maternales,
          cargasInvalidas: f.cargas_invalidas,
        },
      ]),
    );
  }

  /** Topes y tasas con que se calculó. Lo que no esté guardado no aparece. */
  async leerParametros(idCalculoPeriodo: number): Promise<Partial<ParametroGeneral>> {
    const { data, error } = await this.supabase
      .from('nomina_calculo_parametro')
      .select('clave, valor_numerico')
      .eq('id_calculo_periodo', idCalculoPeriodo)
      .eq('grupo', 'parametros_generales')
      .not('valor_numerico', 'is', null);
    if (error) lanzarErrorSupabaseRepositorio(error, 'leer los parámetros usados en la nómina');
    return Object.fromEntries(
      (data ?? []).map((fila) => [fila.clave, Number(fila.valor_numerico)]),
    ) as Partial<ParametroGeneral>;
  }
}
