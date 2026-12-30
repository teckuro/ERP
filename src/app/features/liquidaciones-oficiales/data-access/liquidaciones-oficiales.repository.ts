import { Injectable, isDevMode } from '@angular/core';

import type { Database, Json } from '../../../core/models/database.types';
import { lanzarErrorSupabaseRepositorio } from '../../../core/errors/erp-supabase-user-message';
import { leerPorBloques, leerTodasLasFilas } from '../../../shared/dominio/paginacion';
import { injectSupabase } from '../../../core/services/supabase.service';
import {
  parseEstadoRevisionMetadata,
  type LiquidacionAccionUiEstado,
  type LiquidacionAccionUiTipo,
} from '../rules/liquidaciones-acciones-ui.rules';
import {
  parseFormaPago,
  parseResultadoLoteRevision,
  type DatosPagoLiquidacion,
  type ResultadoLoteRevision,
} from '../rules/liquidaciones-pago.rules';
import type {
  GenerarLiquidacionesParams,
  LiquidacionConcepto,
  LiquidacionEmision,
  LiquidacionEmisionCanal,
  LiquidacionPeriodo,
  LiquidacionPeriodoPago,
  LiquidacionRevisionEvento,
  LiquidacionTrabajador,
} from '../models/liquidacion-oficial.model';

type Tables = Database['public']['Tables'];
type LiquidacionPeriodoRow = Tables['nomina_liquidacion_periodo']['Row'];
type LiquidacionTrabajadorRow = Tables['nomina_liquidacion_trabajador']['Row'];
type LiquidacionConceptoRow = Tables['nomina_liquidacion_concepto']['Row'];
type LiquidacionEmisionRow = Tables['nomina_liquidacion_emision']['Row'];
type LiquidacionRevisionEventoRow = Tables['nomina_liquidacion_revision_evento']['Row'];

/** Con unos 25 conceptos por persona, 25 liquidaciones quedan lejos del tope de 1.000 filas. */
const LIQUIDACIONES_POR_CONSULTA = 25;

/** Sin fecha de pago y sin estado de pagada: lo contrario de `liquidacionPagada`. */
const PAGADA = '(pago_registrado,documento_enviado)';
const ESTADO_SIN_PAGAR = [
  `estado_revision.not.in.${PAGADA}`,
  'and(estado_revision.is.null,metadata->>estadoRevision.is.null)',
  `and(estado_revision.is.null,metadata->>estadoRevision.not.in.${PAGADA})`,
].join(',');

@Injectable({ providedIn: 'root' })
export class LiquidacionesOficialesRepository {
  private readonly supabase = injectSupabase();

  async obtenerLiquidacionPeriodo(
    periodo: string,
    idCalculoPeriodo?: number | null,
  ): Promise<LiquidacionPeriodo | null> {
    let query = this.supabase
      .from('nomina_liquidacion_periodo')
      .select('*')
      .eq('periodo', periodo)
      .eq('activo', true)
      .order('fecha_generacion', { ascending: false })
      .limit(1);
    if (idCalculoPeriodo != null) {
      query = query.eq('id_calculo_periodo', idCalculoPeriodo);
    }
    const { data, error } = await query.maybeSingle();
    if (error) lanzarErrorSupabaseRepositorio(error, 'consultar la liquidación oficial del período');
    return data ? mapPeriodoRow(data) : null;
  }

  /**
   * Las liquidaciones vigentes de varios cálculos y si falta pagar a alguien. De cada una llega a
   * lo más una persona por pregunta: el tamaño no depende de la dotación.
   */
  async listarPagoPorCalculo(idsCalculo: readonly number[]): Promise<LiquidacionPeriodoPago[]> {
    const { data, error } = await leerPorBloques(idsCalculo, (bloque, desde, hasta) =>
      this.supabase
        .from('nomina_liquidacion_periodo')
        .select(
          `id_liquidacion_periodo, id_calculo_periodo, periodo, version,
          personas:nomina_liquidacion_trabajador(id_liquidacion_trabajador),
          sin_pagar:nomina_liquidacion_trabajador(id_liquidacion_trabajador)`,
        )
        .in('id_calculo_periodo', bloque)
        .eq('activo', true)
        .is('sin_pagar.fecha_pago', null)
        .or(ESTADO_SIN_PAGAR, { referencedTable: 'sin_pagar' })
        .limit(1, { referencedTable: 'personas' })
        .limit(1, { referencedTable: 'sin_pagar' })
        .order('id_liquidacion_periodo', { ascending: true })
        .range(desde, hasta),
    );
    if (error) lanzarErrorSupabaseRepositorio(error, 'consultar las liquidaciones de los meses');
    return data.map((fila) => ({
      idLiquidacionPeriodo: fila.id_liquidacion_periodo,
      idCalculoPeriodo: fila.id_calculo_periodo,
      periodo: fila.periodo,
      version: Number(fila.version ?? 1),
      conPersonas: fila.personas.length > 0,
      conSinPagar: fila.sin_pagar.length > 0,
    }));
  }

  async obtenerLiquidacionesTrabajadores(idLiquidacionPeriodo: number): Promise<LiquidacionTrabajador[]> {
    const { data, error } = await leerTodasLasFilas((desde, hasta) =>
      this.supabase
        .from('nomina_liquidacion_trabajador')
        .select('*')
        .eq('id_liquidacion_periodo', idLiquidacionPeriodo)
        .order('nombre_trabajador', { ascending: true })
        .order('id_liquidacion_trabajador', { ascending: true })
        .range(desde, hasta),
    );
    if (error) lanzarErrorSupabaseRepositorio(error, 'consultar el listado de trabajadores liquidados');
    return data.map(mapTrabajadorRow);
  }

  async actualizarEstadoRevisionTrabajador(
    idLiquidacionTrabajador: number,
    estadoRevision: string,
    accion?: LiquidacionAccionUiTipo | null,
    metadataFallback?: Record<string, unknown>,
    pago?: DatosPagoLiquidacion,
  ): Promise<LiquidacionTrabajador> {
    const { data, error } = await this.supabase.rpc(
      'actualizar_estado_revision_liquidacion_trabajador',
      {
        p_id_liquidacion_trabajador: idLiquidacionTrabajador,
        p_estado_revision: estadoRevision,
        p_accion: accion ?? undefined,
        p_forma_pago: pago?.formaPago ?? undefined,
        p_fecha_pago: pago?.fechaPago ?? undefined,
      },
    );

    if (!error && data) {
      return mapTrabajadorRow(data);
    }

    const rpcMissing =
      error?.code === 'PGRST202'
      || (error?.message ?? '').toLowerCase().includes('could not find the function');

    // El pago no tiene respaldo local: forma y fecha solo existen con la RPC de LIQ-PAGO-01.
    if (!rpcMissing || accion === 'registrar_pago') {
      lanzarErrorSupabaseRepositorio(error, 'guardar el estado de revisión del trabajador');
    }

    const { data: actual, error: readError } = await this.supabase
      .from('nomina_liquidacion_trabajador')
      .select('*')
      .eq('id_liquidacion_trabajador', idLiquidacionTrabajador)
      .single();
    if (readError || !actual) {
      lanzarErrorSupabaseRepositorio(readError, 'consultar la liquidación del trabajador');
    }

    const metadata = {
      ...parseRecord(actual.metadata),
      estadoRevision: estadoRevision,
      ...(metadataFallback ?? {}),
    };

    const { data: actualizado, error: updateError } = await this.supabase
      .from('nomina_liquidacion_trabajador')
      .update({
        metadata: metadata as NonNullable<Json>,
        estado_revision: estadoRevision,
      })
      .eq('id_liquidacion_trabajador', idLiquidacionTrabajador)
      .select('*')
      .single();

    if (updateError || !actualizado) {
      lanzarErrorSupabaseRepositorio(updateError, 'guardar el estado de revisión del trabajador');
    }
    return mapTrabajadorRow(actualizado);
  }

  /** LIQ-PAGO-01: aplica la acción fila por fila; una fila rechazada no revierte a las demás. */
  async actualizarEstadoRevisionLote(
    ids: readonly number[],
    estadoRevision: LiquidacionAccionUiEstado,
    accion: LiquidacionAccionUiTipo,
    pago?: DatosPagoLiquidacion,
  ): Promise<ResultadoLoteRevision> {
    const { data, error } = await this.supabase.rpc('actualizar_estado_revision_liquidaciones_lote', {
      p_ids: [...ids],
      p_estado_revision: estadoRevision,
      p_accion: accion,
      p_forma_pago: pago?.formaPago ?? undefined,
      p_fecha_pago: pago?.fechaPago ?? undefined,
    });
    if (error) {
      lanzarErrorSupabaseRepositorio(error, 'actualizar las liquidaciones seleccionadas');
    }
    return parseResultadoLoteRevision(data);
  }

  /** Cuáles de estas liquidaciones corresponden a un sueldo ya pagado con otra versión (FIN-03). */
  async listarConPagoPrevio(ids: readonly number[]): Promise<number[]> {
    const { data, error } = await this.supabase.rpc('liquidaciones_con_pago_previo', {
      p_ids: [...ids],
    });
    if (error) {
      lanzarErrorSupabaseRepositorio(error, 'revisar los pagos anteriores');
    }
    return data ?? [];
  }

  async emitirLiquidacionTrabajador(
    idLiquidacionTrabajador: number,
    canal: LiquidacionEmisionCanal,
    metadata?: Record<string, unknown>,
  ): Promise<LiquidacionEmision> {
    const { data, error } = await this.supabase.rpc('emitir_liquidacion_trabajador', {
      p_id_liquidacion_trabajador: idLiquidacionTrabajador,
      p_canal: canal,
      p_metadata: (metadata ?? {}) as Json,
    });
    if (error || !data) {
      lanzarErrorSupabaseRepositorio(error, 'registrar la emisión de la liquidación');
    }
    return mapEmisionRow(data as LiquidacionEmisionRow);
  }

  async obtenerDetalleTrabajador(idLiquidacionTrabajador: number): Promise<LiquidacionConcepto[]> {
    const { data, error } = await this.supabase
      .from('nomina_liquidacion_concepto')
      .select('*')
      .eq('id_liquidacion_trabajador', idLiquidacionTrabajador)
      .order('orden', { ascending: true });
    if (error) lanzarErrorSupabaseRepositorio(error, 'consultar el detalle de conceptos del trabajador');
    return (data ?? []).map(mapConceptoRow);
  }

  /** Conceptos de varias liquidaciones, por tandas: cada consulta devuelve hasta 1.000 filas. */
  async obtenerConceptosTrabajadores(
    ids: readonly number[],
  ): Promise<Map<number, LiquidacionConcepto[]>> {
    const tandas: number[][] = [];
    for (let i = 0; i < ids.length; i += LIQUIDACIONES_POR_CONSULTA) {
      tandas.push(ids.slice(i, i + LIQUIDACIONES_POR_CONSULTA));
    }
    const respuestas = await Promise.all(
      tandas.map((tanda) =>
        leerTodasLasFilas((desde, hasta) =>
          this.supabase
            .from('nomina_liquidacion_concepto')
            .select('*')
            .in('id_liquidacion_trabajador', tanda)
            .order('orden', { ascending: true })
            .order('id_liquidacion_concepto', { ascending: true })
            .range(desde, hasta),
        ),
      ),
    );
    const porTrabajador = new Map<number, LiquidacionConcepto[]>();
    for (const { data, error } of respuestas) {
      if (error) lanzarErrorSupabaseRepositorio(error, 'consultar el detalle de las liquidaciones');
      for (const concepto of data.map(mapConceptoRow)) {
        const lista = porTrabajador.get(concepto.idLiquidacionTrabajador) ?? [];
        lista.push(concepto);
        porTrabajador.set(concepto.idLiquidacionTrabajador, lista);
      }
    }
    return porTrabajador;
  }

  /** Nómina y versión a las que pertenece la liquidación de una persona. */
  async ubicarLiquidacion(
    idLiquidacionTrabajador: number,
  ): Promise<{ idNomina: string; idLiquidacionPeriodo: number } | null> {
    const { data: fila, error } = await this.supabase
      .from('nomina_liquidacion_trabajador')
      .select('id_liquidacion_periodo')
      .eq('id_liquidacion_trabajador', idLiquidacionTrabajador)
      .maybeSingle();
    if (error) lanzarErrorSupabaseRepositorio(error, 'consultar la liquidación del trabajador');
    if (!fila) return null;
    const { data: periodo, error: errorPeriodo } = await this.supabase
      .from('nomina_liquidacion_periodo')
      .select('id_liquidacion_periodo, id_nomina_periodo')
      .eq('id_liquidacion_periodo', fila.id_liquidacion_periodo)
      .maybeSingle();
    if (errorPeriodo) {
      lanzarErrorSupabaseRepositorio(errorPeriodo, 'consultar la nómina de la liquidación');
    }
    return periodo?.id_nomina_periodo
      ? { idNomina: periodo.id_nomina_periodo, idLiquidacionPeriodo: periodo.id_liquidacion_periodo }
      : null;
  }

  async listarEmisionesTrabajador(idLiquidacionTrabajador: number): Promise<LiquidacionEmision[]> {
    const { data, error } = await this.supabase
      .from('nomina_liquidacion_emision')
      .select('*')
      .eq('id_liquidacion_trabajador', idLiquidacionTrabajador)
      .order('emitido_en', { ascending: false });
    if (error) lanzarErrorSupabaseRepositorio(error, 'consultar el historial de emisiones de la liquidación');
    return (data ?? []).map((row) => mapEmisionRow(row as LiquidacionEmisionRow));
  }

  async listarEventosRevisionTrabajador(
    idLiquidacionTrabajador: number,
  ): Promise<LiquidacionRevisionEvento[]> {
    const { data, error } = await this.supabase
      .from('nomina_liquidacion_revision_evento')
      .select('*')
      .eq('id_liquidacion_trabajador', idLiquidacionTrabajador)
      .order('registrado_en', { ascending: false });
    if (error) {
      lanzarErrorSupabaseRepositorio(error, 'consultar el historial de revisión de la liquidación');
    }
    return (data ?? []).map((row) => mapRevisionEventoRow(row as LiquidacionRevisionEventoRow));
  }

  async listarEventosRevisionPeriodo(
    idLiquidacionPeriodo: number,
  ): Promise<LiquidacionRevisionEvento[]> {
    const { data, error } = await this.supabase
      .from('nomina_liquidacion_revision_evento')
      .select('*')
      .eq('id_liquidacion_periodo', idLiquidacionPeriodo)
      .order('registrado_en', { ascending: false });
    if (error) {
      lanzarErrorSupabaseRepositorio(error, 'consultar el historial de revisión del período');
    }
    return (data ?? []).map((row) => mapRevisionEventoRow(row as LiquidacionRevisionEventoRow));
  }

  async listarEmisionesPeriodo(idLiquidacionPeriodo: number): Promise<LiquidacionEmision[]> {
    const { data, error } = await this.supabase
      .from('nomina_liquidacion_emision')
      .select('*')
      .eq('id_liquidacion_periodo', idLiquidacionPeriodo)
      .order('emitido_en', { ascending: false });
    if (error) {
      lanzarErrorSupabaseRepositorio(error, 'consultar el historial de emisiones del período');
    }
    return (data ?? []).map((row) => mapEmisionRow(row as LiquidacionEmisionRow));
  }

  async generarLiquidacionesOficiales(params: GenerarLiquidacionesParams): Promise<LiquidacionPeriodo> {
    const { data, error } = await this.supabase.rpc('generar_liquidaciones_oficiales', {
      p_id_calculo_periodo: params.idCalculoPeriodo,
      p_periodo: params.periodo,
      p_metadata: (params.metadata ?? {}) as Json,
    });
    if (error || !data) {
      logRpcError(params, error);
      lanzarErrorSupabaseRepositorio(error, 'generar las liquidaciones oficiales');
    }
    return mapPeriodoRow(data as LiquidacionPeriodoRow);
  }
}

function mapPeriodoRow(row: LiquidacionPeriodoRow): LiquidacionPeriodo {
  return {
    idLiquidacionPeriodo: row.id_liquidacion_periodo,
    idCalculoPeriodo: row.id_calculo_periodo,
    idNominaPeriodo: row.id_nomina_periodo ?? null,
    periodo: row.periodo,
    version: Number(row.version ?? 1),
    estado: 'generada',
    fechaGeneracion: row.fecha_generacion,
    usuarioGeneracionId: row.usuario_generacion_id ?? null,
    usuarioGeneracionLabel: row.usuario_generacion_label ?? null,
    totalTrabajadores: Number(row.total_trabajadores ?? 0),
    totalHaberes: Number(row.total_haberes ?? 0),
    totalDescuentos: Number(row.total_descuentos ?? 0),
    totalLiquido: Number(row.total_liquido ?? 0),
    metadata: parseRecord(row.metadata),
  };
}

function parseEstadoRevisionDesdeColumna(
  row: LiquidacionTrabajadorRow,
): LiquidacionAccionUiEstado | null {
  const raw = row.estado_revision;
  if (typeof raw !== 'string' || !raw.trim()) return null;
  return parseEstadoRevisionMetadata({ estadoRevision: raw });
}

function mapTrabajadorRow(row: LiquidacionTrabajadorRow): LiquidacionTrabajador {
  return {
    idLiquidacionTrabajador: row.id_liquidacion_trabajador,
    idPersona: row.id_persona ?? null,
    idContrato: row.id_contrato ?? null,
    rut: row.rut ?? null,
    nombreTrabajador: row.nombre_trabajador,
    cargo: row.cargo ?? null,
    centroCosto: row.centro_costo ?? null,
    fechaIngreso: row.fecha_ingreso ?? null,
    diasTrabajados: row.dias_trabajados == null ? null : Number(row.dias_trabajados),
    baseImponible: Number(row.base_imponible ?? 0),
    baseTributable: Number(row.base_tributable ?? 0),
    totalHaberes: Number(row.total_haberes ?? 0),
    totalDescuentos: Number(row.total_descuentos ?? 0),
    totalAportesEmpleadorReferencia: Number(row.total_aportes_empleador_referencia ?? 0),
    liquidoPagar: Number(row.liquido_pagar ?? 0),
    estado: 'generada',
    estadoRevision:
      parseEstadoRevisionDesdeColumna(row)
      ?? parseEstadoRevisionMetadata(parseRecord(row.metadata)),
    formaPago: parseFormaPago(row.forma_pago),
    fechaPago: row.fecha_pago ?? null,
    observaciones: parseArray(row.observaciones),
    metadata: parseRecord(row.metadata),
  };
}

function mapEmisionRow(row: LiquidacionEmisionRow): LiquidacionEmision {
  return {
    idLiquidacionEmision: row.id_liquidacion_emision,
    idLiquidacionTrabajador: row.id_liquidacion_trabajador,
    idLiquidacionPeriodo: row.id_liquidacion_periodo,
    versionLiquidacion: Number(row.version_liquidacion ?? 1),
    usuarioId: row.usuario_id ?? null,
    usuarioLabel: row.usuario_label,
    canal: row.canal as LiquidacionEmisionCanal,
    emitidoEn: row.emitido_en,
    metadata: parseRecord(row.metadata),
  };
}

function mapRevisionEventoRow(row: LiquidacionRevisionEventoRow): LiquidacionRevisionEvento {
  return {
    idLiquidacionRevisionEvento: row.id_liquidacion_revision_evento,
    idLiquidacionTrabajador: row.id_liquidacion_trabajador,
    idLiquidacionPeriodo: row.id_liquidacion_periodo,
    accion: row.accion,
    estadoPrevio: row.estado_previo ?? null,
    estadoNuevo: row.estado_nuevo,
    usuarioId: row.usuario_id ?? null,
    usuarioLabel: row.usuario_label,
    registradoEn: row.registrado_en,
    metadata: parseRecord(row.metadata),
  };
}

function mapConceptoRow(row: LiquidacionConceptoRow): LiquidacionConcepto {
  return {
    idLiquidacionConcepto: row.id_liquidacion_concepto,
    idLiquidacionTrabajador: row.id_liquidacion_trabajador,
    idConcepto: row.id_concepto ?? null,
    codigo: row.codigo ?? null,
    codigoLre: row.codigo_lre ?? null,
    nombre: row.nombre,
    tipo: row.tipo,
    clasificacion: row.clasificacion ?? null,
    cantidad: row.cantidad == null ? null : Number(row.cantidad),
    base: row.base == null ? null : Number(row.base),
    tasa: row.tasa == null ? null : Number(row.tasa),
    monto: Number(row.monto ?? 0),
    orden: Number(row.orden ?? 0),
    metadata: parseRecord(row.metadata),
  };
}

function parseRecord(value: Json | null): Record<string, unknown> {
  return value != null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function parseArray(value: Json | null): unknown[] {
  return Array.isArray(value) ? value : [];
}

function logRpcError(params: GenerarLiquidacionesParams, error: unknown): void {
  if (!isDevMode()) return;
  console.error('[liquidaciones-oficiales] Error generando liquidaciones oficiales', {
    rpc: 'generar_liquidaciones_oficiales',
    periodo: params.periodo,
    idCalculoPeriodo: params.idCalculoPeriodo,
    error,
  });
}
