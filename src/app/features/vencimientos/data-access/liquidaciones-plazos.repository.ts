import { Injectable } from '@angular/core';

import { lanzarSiErrorSupabase } from '../../../core/errors/erp-supabase-user-message';
import { injectSupabase } from '../../../core/services/supabase.service';
import { leerPorBloques } from '../../../shared/dominio/paginacion';
import { parseEstadoRevisionMetadata } from '../../liquidaciones-oficiales/rules/liquidaciones-acciones-ui.rules';
import type { SueldoLiquidado } from '../../liquidaciones-oficiales/rules/pago-anterior.rules';
import { leerEnvio } from '../../remuneraciones-salidas/rules/envio-declaracion.rules';

export interface LiquidacionMes {
  idLiquidacionPeriodo: number;
  idCalculoPeriodo: number;
  periodo: string;
  version: number;
  totalTrabajadores: number;
}

export interface VersionNomina {
  idNomina: string;
  idLiquidacionPeriodo: number;
  version: number;
}

export type SueldoDeLiquidacion = SueldoLiquidado & { idLiquidacionPeriodo: number };

interface SueldoFila {
  id_liquidacion_trabajador: number;
  id_liquidacion_periodo: number;
  id_persona: number | null;
  id_contrato: number | null;
  liquido_pagar: number | null;
  estado_revision: string | null;
  fecha_pago: string | null;
  estado_metadata: unknown;
}

const SELECT_LIQUIDACION = `
  id_liquidacion_periodo,
  id_calculo_periodo,
  periodo,
  version,
  total_trabajadores
`;

const SELECT_VERSION = `
  id_liquidacion_periodo,
  id_nomina_periodo,
  version
`;

const SELECT_SUELDO = `
  id_liquidacion_trabajador,
  id_liquidacion_periodo,
  id_persona,
  id_contrato,
  liquido_pagar,
  estado_revision,
  fecha_pago,
  estado_metadata:metadata->estadoRevision
`;

/**
 * Lo que los plazos necesitan de las liquidaciones, de todos los meses en una sola consulta
 * por tabla. Trae solo las columnas que deciden si algo está pagado o enviado.
 */
@Injectable({ providedIn: 'root' })
export class LiquidacionesPlazosRepository {
  private readonly supabase = injectSupabase();

  /** Liquidaciones activas de esos cálculos, de la más reciente a la más antigua. */
  async listarVigentes(idsCalculo: readonly number[]): Promise<LiquidacionMes[]> {
    const { data, error } = await leerPorBloques(idsCalculo, (ids, desde, hasta) =>
      this.supabase
        .from('nomina_liquidacion_periodo')
        .select(SELECT_LIQUIDACION)
        .in('id_calculo_periodo', ids)
        .eq('activo', true)
        .order('fecha_generacion', { ascending: false })
        .order('id_liquidacion_periodo', { ascending: false })
        .range(desde, hasta),
    );
    lanzarSiErrorSupabase(error, 'consultar las liquidaciones');
    return data.map((fila) => ({
      idLiquidacionPeriodo: fila.id_liquidacion_periodo,
      idCalculoPeriodo: fila.id_calculo_periodo,
      periodo: fila.periodo,
      version: Number(fila.version ?? 1),
      totalTrabajadores: Number(fila.total_trabajadores ?? 0),
    }));
  }

  /** Cuáles de esas liquidaciones ya tienen anotado su envío a Previred. */
  async conEnvioPrevired(idsLiquidacion: readonly number[]): Promise<Set<number>> {
    const { data, error } = await leerPorBloques(idsLiquidacion, (ids, desde, hasta) =>
      this.supabase
        .from('nomina_previred_exportacion')
        .select('id_liquidacion_periodo, metadata')
        .in('id_liquidacion_periodo', ids)
        .not('metadata->envio', 'is', null)
        .order('id_previred_exportacion')
        .range(desde, hasta),
    );
    lanzarSiErrorSupabase(error, 'consultar los envíos a Previred');
    return idsConEnvio(data);
  }

  /** Cuáles de esas liquidaciones ya tienen anotado el envío del Libro. */
  async conEnvioLibro(idsLiquidacion: readonly number[]): Promise<Set<number>> {
    const { data, error } = await leerPorBloques(idsLiquidacion, (ids, desde, hasta) =>
      this.supabase
        .from('nomina_lre_exportacion')
        .select('id_liquidacion_periodo, metadata')
        .in('id_liquidacion_periodo', ids)
        .not('metadata->envio', 'is', null)
        .order('id_lre_exportacion')
        .range(desde, hasta),
    );
    lanzarSiErrorSupabase(error, 'consultar los envíos del Libro');
    return idsConEnvio(data);
  }

  /** Sueldos sin fecha de pago: en un mes ya pagado no trae ninguno. */
  async listarSinFechaPago(idsLiquidacion: readonly number[]): Promise<SueldoDeLiquidacion[]> {
    const { data, error } = await leerPorBloques(idsLiquidacion, (ids, desde, hasta) =>
      this.supabase
        .from('nomina_liquidacion_trabajador')
        .select(SELECT_SUELDO)
        .in('id_liquidacion_periodo', ids)
        .is('fecha_pago', null)
        .order('id_liquidacion_trabajador')
        .range(desde, hasta)
        .returns<SueldoFila[]>(),
    );
    lanzarSiErrorSupabase(error, 'consultar los sueldos por pagar');
    return data.map(mapSueldo);
  }

  /** Todos los sueldos de esas liquidaciones, pagados o no. */
  async listarSueldos(idsLiquidacion: readonly number[]): Promise<SueldoDeLiquidacion[]> {
    const { data, error } = await leerPorBloques(idsLiquidacion, (ids, desde, hasta) =>
      this.supabase
        .from('nomina_liquidacion_trabajador')
        .select(SELECT_SUELDO)
        .in('id_liquidacion_periodo', ids)
        .order('id_liquidacion_trabajador')
        .range(desde, hasta)
        .returns<SueldoFila[]>(),
    );
    lanzarSiErrorSupabase(error, 'consultar los pagos anteriores');
    return data.map(mapSueldo);
  }

  /** Todas las versiones de liquidaciones de esas nóminas, también las reemplazadas. */
  async listarVersiones(idsNomina: readonly string[]): Promise<VersionNomina[]> {
    if (!idsNomina.length) return [];
    const { data, error } = await this.supabase
      .from('nomina_liquidacion_periodo')
      .select(SELECT_VERSION)
      .in('id_nomina_periodo', [...idsNomina]);
    lanzarSiErrorSupabase(error, 'consultar las versiones de las liquidaciones');
    return (data ?? []).flatMap((fila) =>
      fila.id_nomina_periodo
        ? {
            idNomina: fila.id_nomina_periodo,
            idLiquidacionPeriodo: fila.id_liquidacion_periodo,
            version: Number(fila.version ?? 1),
          }
        : [],
    );
  }
}

const idsConEnvio = (
  filas: readonly { id_liquidacion_periodo: number; metadata: unknown }[],
): Set<number> =>
  new Set(filas.filter((f) => leerEnvio(f.metadata)).map((f) => f.id_liquidacion_periodo));

const mapSueldo = (fila: SueldoFila): SueldoDeLiquidacion => ({
  idLiquidacionTrabajador: fila.id_liquidacion_trabajador,
  idLiquidacionPeriodo: fila.id_liquidacion_periodo,
  idPersona: fila.id_persona,
  idContrato: fila.id_contrato,
  liquidoPagar: Number(fila.liquido_pagar ?? 0),
  estado: 'generada',
  estadoRevision:
    parseEstadoRevisionMetadata({ estadoRevision: fila.estado_revision }) ??
    parseEstadoRevisionMetadata({ estadoRevision: fila.estado_metadata }),
  fechaPago: fila.fecha_pago,
  metadata: {},
});
