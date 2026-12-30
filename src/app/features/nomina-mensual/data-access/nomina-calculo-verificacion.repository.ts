import { Injectable } from '@angular/core';

import { lanzarSiErrorSupabase } from '../../../core/errors/erp-supabase-user-message';
import { injectSupabase } from '../../../core/services/supabase.service';
import { leerTodasLasFilas } from '../../../shared/dominio/paginacion';
import type {
  TrabajadorCalculoIdentidad,
  VerificacionCalculoServidor,
} from '../models/calculo-servidor-verificacion.models';
import type { DiferenciaCalculoTrabajador } from '../rules/calculo-servidor-comparacion.rules';

/**
 * CALC-SRV-01/02: lectura de `nomina_calculo_verificacion` y `nomina_politica_calculo`.
 * Solo lee: las escribe service_role (la Edge Function calcular-nomina y los scripts).
 */
@Injectable({ providedIn: 'root' })
export class NominaCalculoVerificacionRepository {
  private readonly supabase = injectSupabase();

  async obtenerUltima(nominaPeriodoId: string): Promise<VerificacionCalculoServidor | null> {
    const { data, error } = await this.supabase
      .from('nomina_calculo_verificacion')
      .select(
        'id_nomina_periodo, id_calculo_periodo, coincide, trabajadores_comparados, trabajadores_con_diferencia, diferencias, verificado_at',
      )
      .eq('id_nomina_periodo', nominaPeriodoId)
      .order('verificado_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    lanzarSiErrorSupabase(error, 'consultar la verificación del cálculo');
    if (!data) return null;
    return {
      nominaPeriodoId: data.id_nomina_periodo,
      idCalculoPeriodo: data.id_calculo_periodo,
      coincide: data.coincide,
      trabajadoresComparados: data.trabajadores_comparados,
      trabajadoresConDiferencia: data.trabajadores_con_diferencia,
      verificadoAt: data.verificado_at,
      diferencias: Array.isArray(data.diferencias)
        ? (data.diferencias as unknown as DiferenciaCalculoTrabajador[])
        : [],
    };
  }

  /**
   * CALC-SRV-02: si la empresa exige que el servidor verifique el cálculo antes de
   * aprobar. RLS solo deja leer la fila de la empresa del usuario.
   */
  async verificacionObligatoria(): Promise<boolean> {
    const { data, error } = await this.supabase
      .from('nomina_politica_calculo')
      .select('verificacion_servidor_obligatoria')
      .maybeSingle();
    lanzarSiErrorSupabase(error, 'consultar si el cálculo exige verificación');
    return data?.verificacion_servidor_obligatoria === true;
  }

  /** Nombre y RUT del snapshot comparado, para mostrar las diferencias por trabajador. */
  async listarIdentidades(
    idCalculoPeriodo: number,
    idsPersona: readonly number[],
  ): Promise<TrabajadorCalculoIdentidad[]> {
    if (idsPersona.length === 0) return [];
    const { data, error } = await this.supabase
      .from('nomina_calculo_trabajador')
      .select('id_persona, rut, nombre_completo_snapshot')
      .eq('id_calculo_periodo', idCalculoPeriodo)
      .in('id_persona', [...idsPersona]);
    lanzarSiErrorSupabase(error, 'consultar a los trabajadores del cálculo');
    return (data ?? []).map((fila) => ({
      idPersona: fila.id_persona,
      rut: fila.rut,
      nombre: fila.nombre_completo_snapshot,
    }));
  }

  /** M6: nombres de quienes quedan con líquido negativo en el cálculo. */
  async listarLiquidosNegativos(idCalculoPeriodo: number): Promise<string[]> {
    const { data, error } = await leerTodasLasFilas((desde, hasta) =>
      this.supabase
        .from('nomina_calculo_trabajador')
        .select('nombre_completo_snapshot')
        .eq('id_calculo_periodo', idCalculoPeriodo)
        .lt('liquido_preliminar', 0)
        .order('nombre_completo_snapshot', { ascending: true })
        .order('id_calculo_trabajador', { ascending: true })
        .range(desde, hasta),
    );
    lanzarSiErrorSupabase(error, 'revisar los líquidos del cálculo');
    return data.map((fila) => fila.nombre_completo_snapshot);
  }
}
