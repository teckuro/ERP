import { Injectable } from '@angular/core';

import { lanzarSiErrorSupabase } from '../../../core/errors/erp-supabase-user-message';
import { injectSupabase } from '../../../core/services/supabase.service';
import { leerTodasLasFilas } from '../../../shared/dominio/paginacion';
import type { LiquidacionReporte } from '../models/reportes.model';

/** Los ids van en la dirección de la consulta: por bloques para que no se corte. */
const IDS_POR_BLOQUE = 150;

@Injectable({ providedIn: 'root' })
export class ReportesRepository {
  private readonly supabase = injectSupabase();

  /**
   * Liquidaciones guardadas de esas versiones, con los aportes de la empresa. Los aportes salen
   * de los conceptos: `total_aportes_empleador_referencia` no los trae todos.
   */
  async listarLiquidaciones(
    idsPeriodo: readonly number[],
    conAportes = true,
  ): Promise<LiquidacionReporte[]> {
    if (!idsPeriodo.length) return [];
    const { data, error } = await leerTodasLasFilas((desde, hasta) =>
      this.supabase
        .from('nomina_liquidacion_trabajador')
        .select(
          'id_liquidacion_trabajador, id_liquidacion_periodo, id_persona, nombre_trabajador, centro_costo, total_haberes, total_descuentos, liquido_pagar',
        )
        .in('id_liquidacion_periodo', [...idsPeriodo])
        .order('id_liquidacion_trabajador')
        .range(desde, hasta),
    );
    lanzarSiErrorSupabase(error, 'cargar las liquidaciones');
    const aportes = conAportes
      ? await this.sumarAportes(data.map((fila) => fila.id_liquidacion_trabajador))
      : new Map<number, number>();
    return data.map((fila) => ({
      idLiquidacionPeriodo: fila.id_liquidacion_periodo,
      idLiquidacionTrabajador: fila.id_liquidacion_trabajador,
      idPersona: fila.id_persona,
      nombre: fila.nombre_trabajador,
      centroCosto: fila.centro_costo,
      haberes: Number(fila.total_haberes),
      descuentos: Number(fila.total_descuentos),
      liquido: Number(fila.liquido_pagar),
      aportes: aportes.get(fila.id_liquidacion_trabajador) ?? 0,
      conAportes: aportes.has(fila.id_liquidacion_trabajador),
    }));
  }

  private async sumarAportes(ids: readonly number[]): Promise<Map<number, number>> {
    const bloques: number[][] = [];
    for (let i = 0; i < ids.length; i += IDS_POR_BLOQUE) {
      bloques.push(ids.slice(i, i + IDS_POR_BLOQUE));
    }
    const respuestas = await Promise.all(
      bloques.map((bloque) =>
        leerTodasLasFilas((desde, hasta) =>
          this.supabase
            .from('nomina_liquidacion_concepto')
            .select('id_liquidacion_trabajador, monto')
            .eq('tipo', 'cotizacion')
            .in('id_liquidacion_trabajador', bloque)
            .order('id_liquidacion_concepto')
            .range(desde, hasta),
        ),
      ),
    );
    const aportes = new Map<number, number>();
    for (const { data, error } of respuestas) {
      lanzarSiErrorSupabase(error, 'cargar los aportes de la empresa');
      for (const { id_liquidacion_trabajador: id, monto } of data) {
        aportes.set(id, (aportes.get(id) ?? 0) + Number(monto));
      }
    }
    return aportes;
  }
}
