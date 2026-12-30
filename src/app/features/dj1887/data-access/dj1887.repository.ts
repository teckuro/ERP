import { Injectable } from '@angular/core';

import { lanzarSiErrorSupabase } from '../../../core/errors/erp-supabase-user-message';
import { injectSupabase } from '../../../core/services/supabase.service';
import { leerTodasLasFilas } from '../../../shared/dominio/paginacion';
import { TRAZA_REBAJA_ZONA_EXTREMA } from '../../nomina-mensual/rules/proceso-mensual-zona-extrema.rules';
import type { FiniquitoDj } from '../models/dj1887.model';
import {
  mapFiniquitoDj,
  mapLiquidacionDj,
  type ConceptoDjRow,
  type FiniquitoDjRow,
  type LiquidacionDjRow,
  type LiquidacionLeida,
  type RebajaZonaRow,
} from './dj1887.mapper';

/** Los ids van en la dirección de la consulta: por bloques para que no se corte. */
const IDS_POR_BLOQUE = 150;

const SELECT_LIQUIDACION =
  'id_liquidacion_trabajador, id_liquidacion_periodo, id_calculo_periodo, id_persona, nombre_trabajador, rut, base_tributable, base_imponible, total_haberes, fecha_pago, estado_revision';
const SELECT_CONCEPTO =
  'id_liquidacion_concepto, id_liquidacion_trabajador, tipo, codigo_lre, monto, metadata';
const SELECT_FINIQUITO = `
  id_finiquito,
  estado,
  termino,
  lineas,
  contrato:contrato!inner(
    id_persona,
    persona:persona!inner(rut, dv, nombres, apellido_paterno, apellido_materno)
  )
`;

export interface JornadaRow {
  id_persona: number | null;
  tipo_jornada_nombre: string | null;
}

function enBloques<T>(items: readonly T[]): T[][] {
  const bloques: T[][] = [];
  for (let i = 0; i < items.length; i += IDS_POR_BLOQUE) {
    bloques.push(items.slice(i, i + IDS_POR_BLOQUE));
  }
  return bloques;
}

/** Lecturas de la DJ 1887. No guarda nada. */
@Injectable({ providedIn: 'root' })
export class Dj1887Repository {
  private readonly supabase = injectSupabase();

  /** Liquidaciones de esas versiones, con el detalle por concepto. */
  async listarLiquidaciones(idsVersion: readonly number[]): Promise<LiquidacionLeida[]> {
    if (!idsVersion.length) return [];
    const { data, error } = await leerTodasLasFilas((desde, hasta) =>
      this.supabase
        .from('nomina_liquidacion_trabajador')
        .select(SELECT_LIQUIDACION)
        .in('id_liquidacion_periodo', [...idsVersion])
        .order('id_liquidacion_trabajador')
        .range(desde, hasta)
        .returns<LiquidacionDjRow[]>(),
    );
    lanzarSiErrorSupabase(error, 'cargar las liquidaciones del año');
    const conceptos = await this.listarConceptos(data.map((f) => f.id_liquidacion_trabajador));
    const rebajas = await this.listarRebajasZona(data.flatMap((f) => f.id_calculo_periodo ?? []));
    return data.map((fila) =>
      mapLiquidacionDj(
        fila,
        conceptos.get(fila.id_liquidacion_trabajador) ?? [],
        rebajas.get(`${fila.id_calculo_periodo}:${fila.id_persona}`),
      ),
    );
  }

  /** Rebaja de zona extrema que el cálculo dejó en su traza, por cálculo y persona. */
  private async listarRebajasZona(idsCalculo: readonly number[]): Promise<Map<string, number>> {
    const rebajas = new Map<string, number>();
    for (const bloque of enBloques([...new Set(idsCalculo)])) {
      const { data, error } = await leerTodasLasFilas((desde, hasta) =>
        this.supabase
          .from('nomina_calculo_trazabilidad')
          .select(
            'id_trazabilidad, valor_resultado, trabajador:nomina_calculo_trabajador!inner(id_calculo_periodo, id_persona)',
          )
          .eq('codigo', TRAZA_REBAJA_ZONA_EXTREMA)
          .in('id_calculo_periodo', bloque)
          .order('id_trazabilidad')
          .range(desde, hasta)
          .returns<RebajaZonaRow[]>(),
      );
      lanzarSiErrorSupabase(error, 'cargar la rebaja de zona extrema');
      for (const { valor_resultado, trabajador } of data) {
        const clave = `${trabajador.id_calculo_periodo}:${trabajador.id_persona}`;
        rebajas.set(clave, Number(valor_resultado) || 0);
      }
    }
    return rebajas;
  }

  private async listarConceptos(ids: readonly number[]): Promise<Map<number, ConceptoDjRow[]>> {
    const porLiquidacion = new Map<number, ConceptoDjRow[]>();
    // De a uno: con miles de liquidaciones, todos a la vez saturan la conexión.
    for (const bloque of enBloques(ids)) {
      const { data, error } = await leerTodasLasFilas((desde, hasta) =>
        this.supabase
          .from('nomina_liquidacion_concepto')
          .select(SELECT_CONCEPTO)
          .in('id_liquidacion_trabajador', bloque)
          .order('id_liquidacion_concepto')
          .range(desde, hasta)
          .returns<ConceptoDjRow[]>(),
      );
      lanzarSiErrorSupabase(error, 'cargar el detalle de las liquidaciones');
      for (const fila of data) {
        const lista = porLiquidacion.get(fila.id_liquidacion_trabajador);
        if (lista) lista.push(fila);
        else porLiquidacion.set(fila.id_liquidacion_trabajador, [fila]);
      }
    }
    return porLiquidacion;
  }

  /** Finiquitos con término en el año, menos los anulados. */
  async listarFiniquitos(anio: number): Promise<FiniquitoDj[]> {
    const { data, error } = await leerTodasLasFilas((desde, hasta) =>
      this.supabase
        .from('finiquito_contrato')
        .select(SELECT_FINIQUITO)
        .neq('estado', 'anulado')
        .gte('termino', `${anio}-01-01`)
        .lte('termino', `${anio}-12-31`)
        .order('id_finiquito')
        .range(desde, hasta)
        .returns<FiniquitoDjRow[]>(),
    );
    lanzarSiErrorSupabase(error, 'cargar los finiquitos del año');
    return data.map(mapFiniquitoDj);
  }

  async listarJornadas(idsPersona: readonly number[]): Promise<JornadaRow[]> {
    const filas: JornadaRow[] = [];
    for (const bloque of enBloques([...new Set(idsPersona)])) {
      const { data, error } = await this.supabase
        .from('vw_persona_factores')
        .select('id_persona, tipo_jornada_nombre')
        .in('id_persona', bloque);
      lanzarSiErrorSupabase(error, 'cargar las jornadas de los trabajadores');
      filas.push(...((data ?? []) as JornadaRow[]));
    }
    return filas;
  }
}
