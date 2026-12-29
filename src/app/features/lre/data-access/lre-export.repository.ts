import { Injectable } from '@angular/core';

import type { Database, Json } from '../../../core/models/database.types';
import { lanzarErrorSupabaseRepositorio } from '../../../core/errors/erp-supabase-user-message';
import { injectSupabase } from '../../../core/services/supabase.service';
import { leerPorBloques } from '../../../shared/dominio/paginacion';
import {
  leerEnvio,
  resumirExportaciones,
  type ExportacionesLiquidacion,
} from '../../remuneraciones-salidas/rules/envio-declaracion.rules';
import type {
  LreCanalExportacion,
  LreExportacionRegistro,
} from '../models/lre-export.model';

type Tables = Database['public']['Tables'];
type LreExportacionRow = Tables['nomina_lre_exportacion']['Row'];

export interface LreFichaTrabajadorRow {
  id_persona: number | null;
  id_contrato: number | null;
  fingreso: string | null;
  fretiro: string | null;
  tipo_prevision: string | null;
  regimen_previsional_nombre: string | null;
  afp_nombre: string | null;
  salud_tipo: string | null;
  salud_nombre_full: string | null;
  seguro_cesantia: boolean | null;
  cargas: number | null;
  tipo_jornada_nombre: string | null;
  tipo_trabajador_nombre: string | null;
}

export const COLUMNAS_FICHA_LRE = [
  'id_persona',
  'id_contrato',
  'fingreso',
  'fretiro',
  'tipo_prevision',
  'regimen_previsional_nombre',
  'afp_nombre',
  'salud_tipo',
  'salud_nombre_full',
  'seguro_cesantia',
  'cargas',
  'tipo_jornada_nombre',
  'tipo_trabajador_nombre',
] as const satisfies readonly (keyof LreFichaTrabajadorRow)[];

/** Datos del contrato para 1104 (causal de término) y 1142 (ex caja IPS). */
export interface LreContratoTerminoIps {
  causalTerminoLre: number | null;
  excluidoLimiteJornada: boolean;
  exCajaNombre: string | null;
  regimenExCajaNombre: string | null;
}

export interface RegistrarExportacionLreParams {
  idLiquidacionPeriodo: number;
  idNominaPeriodo: string | null;
  totalLineas: number;
  totalTrabajadores: number;
  conceptosSinCodigo: number;
  canal: LreCanalExportacion;
  metadata?: Record<string, unknown>;
}

/** Alcanza para ver la última descarga del archivo y el último envío. */
const EXPORTACIONES_POR_CONSULTA = 50;

@Injectable({ providedIn: 'root' })
export class LreExportRepository {
  private readonly supabase = injectSupabase();

  /** Últimas descargas de una liquidación y el envío anotado, si lo hay. */
  async obtenerExportaciones(
    idLiquidacionPeriodo: number,
  ): Promise<ExportacionesLiquidacion<LreExportacionRegistro>> {
    const { data, error } = await this.supabase
      .from('nomina_lre_exportacion')
      .select('*')
      .eq('id_liquidacion_periodo', idLiquidacionPeriodo)
      .order('exportado_en', { ascending: false })
      .limit(EXPORTACIONES_POR_CONSULTA);

    if (error) {
      if (esTablaInexistente(error)) {
        return { registro: null, archivo: null, envio: null, tablaDesplegada: false };
      }
      lanzarErrorSupabaseRepositorio(error, 'consultar el historial de exportación LRE');
    }

    return resumirExportaciones((data ?? []).map(mapExportacionRow), 'formato_oficial_dt');
  }

  /** Cuáles de estas liquidaciones tienen su envío anotado; `null` si no hay historial. */
  async listarEnviadas(ids: readonly number[]): Promise<ReadonlySet<number> | null> {
    const { data, error } = await leerPorBloques(ids, (bloque, desde, hasta) =>
      this.supabase
        .from('nomina_lre_exportacion')
        .select('id_liquidacion_periodo, metadata')
        .in('id_liquidacion_periodo', bloque)
        .not('metadata->envio', 'is', null)
        .order('id_lre_exportacion', { ascending: true })
        .range(desde, hasta),
    );
    if (error) {
      if (esTablaInexistente(error)) return null;
      lanzarErrorSupabaseRepositorio(error, 'consultar los envíos del Libro');
    }
    return new Set(
      data.filter((fila) => leerEnvio(fila.metadata)).map((fila) => fila.id_liquidacion_periodo),
    );
  }

  /** Código del Libro que hoy tiene cada concepto en el catálogo. */
  async obtenerCodigosVigentes(idsConcepto: readonly number[]): Promise<Map<number, string>> {
    if (idsConcepto.length === 0) return new Map();
    const { data, error } = await this.supabase
      .from('concepto')
      .select('id_concepto, catalogo_lre (codigo_lre)')
      .in('id_concepto', [...new Set(idsConcepto)]);
    if (error) lanzarErrorSupabaseRepositorio(error, 'leer los códigos del libro');
    return new Map(
      (data ?? []).flatMap((fila): [number, string][] => {
        const catalogo = Array.isArray(fila.catalogo_lre) ? fila.catalogo_lre[0] : fila.catalogo_lre;
        return catalogo?.codigo_lre ? [[fila.id_concepto, catalogo.codigo_lre]] : [];
      }),
    );
  }

  /** Datos de la ficha para las columnas 11xx, por persona (y contrato si viene). */
  async obtenerDatosIdentificacion(idsPersona: readonly number[]): Promise<LreFichaTrabajadorRow[]> {
    if (idsPersona.length === 0) return [];
    const { data, error } = await this.supabase
      .from('vw_persona_factores')
      .select(
        'id_persona, id_contrato, fingreso, fretiro, tipo_prevision, regimen_previsional_nombre, afp_nombre, salud_tipo, salud_nombre_full, seguro_cesantia, cargas, tipo_jornada_nombre, tipo_trabajador_nombre',
      )
      .in('id_persona', [...new Set(idsPersona)]);
    if (error) {
      if (esTablaInexistente(error)) return [];
      lanzarErrorSupabaseRepositorio(error, 'leer los datos de identificación de los trabajadores');
    }
    return (data ?? []) as LreFichaTrabajadorRow[];
  }

  /**
   * Causal de término del contrato y ex caja/régimen IPS de la previsión vigente en el período.
   * La ex caja sale del catálogo o, si la ficha la tiene como texto libre, de ese texto.
   */
  async obtenerTerminoEIps(
    idsContrato: readonly number[],
    periodo: string,
  ): Promise<Map<number, LreContratoTerminoIps>> {
    const resultado = new Map<number, LreContratoTerminoIps>();
    const ids = [...new Set(idsContrato)];
    if (ids.length === 0) return resultado;

    const [contratosConCausal, previsiones, exCajas, regimenes] = await Promise.all([
      this.supabase.from('contrato').select('id_contrato, causal_termino_lre, excluido_limite_jornada').in('id_contrato', ids),
      this.supabase
        .from('prevision')
        .select('id_contrato, tipo_prevision, vigencia_inicio, vigencia_fin, id_ex_caja_previsional, id_regimen_ex_caja, nombre_ex_caja, regimen_ex_caja')
        .in('id_contrato', ids)
        .eq('tipo_prevision', 'IPS'),
      this.supabase.from('ex_caja_previsional').select('id_ex_caja_previsional, nombre'),
      this.supabase.from('regimen_ex_caja').select('id_regimen_ex_caja, nombre'),
    ]);
    // Base sin la migración LRE-DT: sin la columna, el Libro sigue y marca la causal como pendiente.
    const contratos = esColumnaInexistente(contratosConCausal.error)
      ? await this.supabase.from('contrato').select('id_contrato, excluido_limite_jornada').in('id_contrato', ids)
          .then((r) => ({ ...r, data: (r.data ?? []).map((c) => ({ ...c, causal_termino_lre: null as number | null })) }))
      : contratosConCausal;
    for (const [r, accion] of [
      [contratos, 'leer la causal de término de los contratos'],
      [previsiones, 'leer la previsión IPS de los trabajadores'],
      [exCajas, 'leer el catálogo de ex cajas'],
      [regimenes, 'leer el catálogo de regímenes de ex caja'],
    ] as const) {
      if (r.error) lanzarErrorSupabaseRepositorio(r.error, accion);
    }

    const nombreExCaja = new Map((exCajas.data ?? []).map((e) => [e.id_ex_caja_previsional, e.nombre]));
    const nombreRegimen = new Map((regimenes.data ?? []).map((e) => [e.id_regimen_ex_caja, e.nombre]));
    const inicioMes = `${periodo.slice(0, 7)}-01`;
    const finMes = `${periodo.slice(0, 7)}-31`;
    const previsionVigente = new Map<number, NonNullable<typeof previsiones.data>[number]>();
    for (const p of previsiones.data ?? []) {
      if (p.vigencia_inicio > finMes || (p.vigencia_fin != null && p.vigencia_fin < inicioMes)) continue;
      const actual = previsionVigente.get(p.id_contrato);
      if (!actual || p.vigencia_inicio > actual.vigencia_inicio) previsionVigente.set(p.id_contrato, p);
    }

    for (const c of contratos.data ?? []) {
      const p = previsionVigente.get(c.id_contrato);
      resultado.set(c.id_contrato, {
        causalTerminoLre: c.causal_termino_lre ?? null,
        excluidoLimiteJornada: c.excluido_limite_jornada === true,
        exCajaNombre:
          (p?.id_ex_caja_previsional != null ? nombreExCaja.get(p.id_ex_caja_previsional) : null)
          ?? (p?.nombre_ex_caja?.trim() || null),
        regimenExCajaNombre:
          (p?.id_regimen_ex_caja != null ? nombreRegimen.get(p.id_regimen_ex_caja) : null)
          ?? (p?.regimen_ex_caja?.trim() || null),
      });
    }
    return resultado;
  }

  /** Comuna de la empresa: es la comuna de prestación de servicios del LRE (1105 y 1106). */
  async obtenerComunaEmpresa(idEmpresa: number): Promise<string | null> {
    const { data, error } = await this.supabase
      .from('empresa')
      .select('comuna')
      .eq('id_empresa', idEmpresa)
      .maybeSingle();
    if (error) {
      lanzarErrorSupabaseRepositorio(error, 'leer la comuna de la empresa');
    }
    return data?.comuna?.trim() || null;
  }

  async registrarExportacion(
    params: RegistrarExportacionLreParams,
  ): Promise<LreExportacionRegistro> {
    const { data, error } = await this.supabase.rpc('registrar_exportacion_lre', {
      p_id_liquidacion_periodo: params.idLiquidacionPeriodo,
      p_id_nomina_periodo: params.idNominaPeriodo ?? undefined,
      p_total_lineas: params.totalLineas,
      p_total_trabajadores: params.totalTrabajadores,
      p_conceptos_sin_codigo: params.conceptosSinCodigo,
      p_canal: params.canal,
      p_metadata: (params.metadata ?? {}) as Json,
    });

    if (!error && data) {
      return mapExportacionRow(data as LreExportacionRow);
    }

    const rpcMissing =
      error?.code === 'PGRST202'
      || (error?.message ?? '').toLowerCase().includes('could not find the function');

    if (rpcMissing) {
      throw new Error(
        'La exportación no quedó registrada: servicio LRE no desplegado en el entorno.',
      );
    }

    lanzarErrorSupabaseRepositorio(error, 'registrar la exportación LRE');
  }
}

function mapExportacionRow(row: LreExportacionRow): LreExportacionRegistro {
  return {
    idLreExportacion: row.id_lre_exportacion,
    idLiquidacionPeriodo: row.id_liquidacion_periodo,
    idNominaPeriodo: row.id_nomina_periodo,
    periodo: row.periodo,
    versionLiquidacion: Number(row.version_liquidacion ?? 1),
    usuarioLabel: row.usuario_label,
    canal: row.canal as LreCanalExportacion,
    totalLineas: Number(row.total_lineas ?? 0),
    totalTrabajadores: Number(row.total_trabajadores ?? 0),
    conceptosSinCodigo: Number(row.conceptos_sin_codigo ?? 0),
    exportadoEn: row.exportado_en,
    envio: leerEnvio(row.metadata),
  };
}

function esColumnaInexistente(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === '42703' || /column .*causal_termino_lre/i.test(error.message ?? '');
}

function esTablaInexistente(error: {
  code?: string;
  message?: string;
  status?: number;
  statusCode?: number;
}): boolean {
  const msg = (error.message ?? '').toLowerCase();
  const status = error.status ?? error.statusCode;
  return (
    error.code === '42P01'
    || error.code === 'PGRST205'
    || status === 404
    || msg.includes('does not exist')
    || msg.includes('could not find the table')
    || msg.includes('schema cache')
  );
}
