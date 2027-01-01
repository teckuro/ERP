import { inject, Injectable } from '@angular/core';

import type { Database, Json } from '../../../core/models/database.types';
import { lanzarErrorSupabaseRepositorio } from '../../../core/errors/erp-supabase-user-message';
import { EmpresaActivaService } from '../../../core/services/empresa-activa.service';
import { injectSupabase } from '../../../core/services/supabase.service';
import { leerPorBloques } from '../../../shared/dominio/paginacion';
import { EmpresasRepository } from '../../empresas/data-access/empresas.repository';
import { resolveEmpresaMutualSnapshot } from '../../nomina-mensual/rules/proceso-mensual-empresa-ley16744.rules';
import {
  leerEnvio,
  resumirExportaciones,
  type ExportacionesLiquidacion,
} from '../../remuneraciones-salidas/rules/envio-declaracion.rules';
import { OBSERVACION_SIN_CAJA } from '../../parametros-generales/rules/parametros-completitud.rules';
import { DatosCierreRepository } from '../../remuneraciones-salidas/data-access/datos-cierre.repository';
import {
  aplicarFichasCongeladas,
  type ApvFicha,
  type CotizacionesExtraFicha,
  type FichaCongelada,
} from '../../remuneraciones-salidas/rules/ficha-congelada.rules';
import type {
  PreviredCanalExportacion,
  PreviredExportacionRegistro,
} from '../models/previred-export.model';
import type { CatalogoPreviredEntrada } from '../rules/previred-mapeo.rules';
import type { CatalogoCampoArchivoEntrada } from '../rules/previred-campo-archivo.rules';
import type {
  PreviredCotizacionesExtra,
  PreviredDatosPersonaFactoresRow,
  PreviredDatosEmpresa,
  PreviredTrabajadorEnriquecido,
} from '../rules/previred-trabajador-datos.rules';
import {
  claveTrabajadorPrevired,
  mapearCodigoCcafPrevired,
  mapearCodigoMutualPrevired,
  mapearFilaPersonaFactores,
} from '../rules/previred-trabajador-datos.rules';

type Tables = Database['public']['Tables'];
type CatalogoPreviredRow = Tables['catalogo_previred']['Row'];
type PreviredExportacionRow = Tables['nomina_previred_exportacion']['Row'];

export interface RegistrarExportacionPreviredParams {
  idLiquidacionPeriodo: number;
  idNominaPeriodo: string | null;
  totalLineas: number;
  totalTrabajadores: number;
  conceptosSinMapeo: number;
  conceptosSinCodigo: number;
  canal: PreviredCanalExportacion;
  metadata?: Record<string, unknown>;
}

const COLUMNAS_FICHA = [
  'id_persona',
  'id_contrato',
  'rut',
  'dv',
  'apellido_paterno',
  'apellido_materno',
  'nombres',
  'sexo',
  'id_pais',
  'pais',
  'tipo_prevision',
  'regimen_previsional_nombre',
  'afp_nombre',
  'tipo_jornada_nombre',
  'tipo_trabajador_nombre',
  'salud_tipo',
  'salud_nombre_full',
  'seguro_cesantia',
  'cargas',
  'fecha_nacimiento',
  'codigo_tipo_contrato',
  'fingreso',
  'fretiro',
] as const satisfies readonly (keyof PreviredDatosPersonaFactoresRow)[];

/** Alcanza para ver la última descarga del archivo y el último envío. */
const EXPORTACIONES_POR_CONSULTA = 50;

interface CodigosApv {
  instituciones: ReadonlyMap<number, string | null>;
  formasPago: ReadonlyMap<number, string | null>;
}

function mapearCotizacionesExtra(
  extra: CotizacionesExtraFicha | undefined,
  codigos: CodigosApv,
): PreviredCotizacionesExtra | null {
  if (!extra) return null;
  const { apv } = extra;
  return {
    cargo: extra.cargo,
    tipoTrabajoPesado: extra.tipoTrabajoPesado,
    indefinidoDesde: extra.indefinidoDesde ?? null,
    apv: apv && {
      codigoInstitucion: codigos.instituciones.get(apv.id_institucion_apv ?? 0) ?? null,
      codigoFormaPago: codigos.formasPago.get(apv.id_forma_pago_apv ?? 0) ?? null,
      depositoConvenido: Number(apv.deposito_convenido_apvi ?? 0),
    },
  };
}

@Injectable({ providedIn: 'root' })
export class PreviredExportRepository {
  private readonly supabase = injectSupabase();
  private readonly empresaActiva = inject(EmpresaActivaService);
  private readonly empresas = inject(EmpresasRepository);
  private readonly datosCierre = inject(DatosCierreRepository);

  async listarCatalogoPrevired(): Promise<{
    entradas: CatalogoPreviredEntrada[];
    tablaDesplegada: boolean;
  }> {
    const { data, error } = await this.supabase
      .from('catalogo_previred')
      .select('codigo_lre, codigo_previred, glosa_previred')
      .eq('vigente', true)
      .order('codigo_lre', { ascending: true });

    if (error) {
      if (esTablaInexistente(error)) {
        return { entradas: [], tablaDesplegada: false };
      }
      lanzarErrorSupabaseRepositorio(error, 'consultar el catálogo Previred');
    }

    return {
      entradas: (data ?? []).map(mapCatalogoRow),
      tablaDesplegada: true,
    };
  }

  async listarCatalogoCampoArchivo(): Promise<{
    entradas: CatalogoCampoArchivoEntrada[];
    columnaDesplegada: boolean;
  }> {
    const { data, error } = await this.supabase
      .from('catalogo_previred')
      .select('codigo_lre, campo_archivo')
      .eq('vigente', true)
      .order('codigo_lre', { ascending: true });

    if (error) {
      if (esTablaInexistente(error) || esColumnaInexistente(error)) {
        return { entradas: [], columnaDesplegada: false };
      }
      lanzarErrorSupabaseRepositorio(error, 'consultar el catálogo de campos Previred');
    }

    const filas = (data ?? []) as unknown as Array<{
      codigo_lre: string;
      campo_archivo: number | null;
    }>;

    return {
      entradas: filas.map((typed) => ({
          codigoLre: String(typed.codigo_lre),
        campoArchivo: typed.campo_archivo == null ? null : Number(typed.campo_archivo),
        destinoSalud: typed.codigo_lre === '3143' ? ('SALUD_FONASA' as const) : null,
      })),
      columnaDesplegada: true,
    };
  }

  /** `congeladas`: ficha con que se calculó la nómina; quien no la tenga sale de la ficha de hoy. */
  async obtenerTrabajadoresEnriquecidos(
    idsPersona: readonly number[],
    nombresFallback: ReadonlyMap<number, string>,
    congeladas: ReadonlyMap<number, FichaCongelada> = new Map(),
  ): Promise<{
    porClave: Map<string, PreviredTrabajadorEnriquecido>;
    porPersona: Map<number, PreviredTrabajadorEnriquecido>;
  }> {
    const porClave = new Map<string, PreviredTrabajadorEnriquecido>();
    const porPersona = new Map<number, PreviredTrabajadorEnriquecido>();
    if (idsPersona.length === 0) return { porClave, porPersona };

    const { data, error } = await this.supabase
      .from('vw_persona_factores')
      .select(
        'id_persona, id_contrato, rut, dv, apellido_paterno, apellido_materno, nombres, sexo, id_pais, pais, tipo_prevision, regimen_previsional_nombre, afp_nombre, tipo_jornada_nombre, tipo_trabajador_nombre, salud_tipo, salud_nombre_full, seguro_cesantia, cargas, fecha_nacimiento, codigo_tipo_contrato, fingreso, fretiro',
      )
      .in('id_persona', [...new Set(idsPersona)]);

    if (error) {
      if (esTablaInexistente(error)) return { porClave, porPersona };
      lanzarErrorSupabaseRepositorio(error, 'enriquecer datos de trabajadores para Previred');
    }

    const pedidas = new Set(idsPersona);
    const filas = aplicarFichasCongeladas(
      (data ?? []) as PreviredDatosPersonaFactoresRow[],
      new Map([...congeladas].filter(([id]) => pedidas.has(id))),
      COLUMNAS_FICHA,
    );
    const sinCopia = filas.filter((f) => f.id_persona != null && !congeladas.has(f.id_persona));
    const contratosSinCopia = sinCopia.flatMap((row) =>
      row.id_contrato == null ? [] : [row.id_contrato],
    );
    const [condiciones, cargas, extrasVivos] = await Promise.all([
      this.obtenerCondicionesPorContrato(contratosSinCopia),
      this.datosCierre.leerCargasPorPersona(sinCopia.map((row) => row.id_persona!)),
      this.obtenerCotizacionesExtra(contratosSinCopia),
    ]);
    const extraDe = (row: PreviredDatosPersonaFactoresRow) => {
      const copia = congeladas.get(row.id_persona ?? 0);
      return copia ? copia.cotizacionesExtra : extrasVivos.get(row.id_contrato ?? 0);
    };
    const codigosApv = await this.obtenerCodigosApv(
      filas.flatMap((row) => extraDe(row)?.apv ?? []),
    );

    for (const row of filas) {
      const idPersona = row.id_persona;
      if (idPersona == null) continue;
      const copia = congeladas.get(idPersona);
      const mapeado = mapearFilaPersonaFactores(
        row,
        nombresFallback.get(idPersona) ?? null,
        copia ? copia.condiciones : condiciones.get(row.id_contrato ?? 0),
        copia ?? cargas.get(idPersona),
        mapearCotizacionesExtra(extraDe(row), codigosApv),
      );
      if (!mapeado) continue;
      porClave.set(claveTrabajadorPrevired(idPersona, mapeado.idContrato), mapeado);
      if (!porPersona.has(idPersona)) {
        porPersona.set(idPersona, mapeado);
      }
    }

    return { porClave, porPersona };
  }

  /** Puesto pesado y APV de la ficha de hoy, para las nóminas sin copia. El APV: el último, como el motor. */
  private async obtenerCotizacionesExtra(
    idsContrato: readonly number[],
  ): Promise<Map<number, CotizacionesExtraFicha>> {
    if (idsContrato.length === 0) return new Map();
    const ids = [...new Set(idsContrato)];
    const [contratos, apvs] = await Promise.all([
      this.supabase
        .from('contrato')
        .select('id_contrato, cargo, tipo_trabajo_pesado, indefinido_desde')
        .in('id_contrato', ids),
      this.supabase
        .from('apv')
        .select(
          'id_apv, id_contrato, id_institucion_apv, id_forma_pago_apv, deposito_convenido_apvi',
        )
        .in('id_contrato', ids),
    ]);
    const error = contratos.error ?? apvs.error;
    if (error) lanzarErrorSupabaseRepositorio(error, 'consultar el trabajo pesado y el APV');

    const ultimoApv = new Map(
      [...(apvs.data ?? [])]
        .sort((a, b) => a.id_apv - b.id_apv)
        .map((fila) => [fila.id_contrato, fila]),
    );
    return new Map(
      (contratos.data ?? []).map((fila) => [
        fila.id_contrato,
        {
          cargo: fila.cargo,
          tipoTrabajoPesado: fila.tipo_trabajo_pesado,
          indefinidoDesde: fila.indefinido_desde,
          apv: ultimoApv.get(fila.id_contrato) ?? null,
        },
      ]),
    );
  }

  /** Los códigos de los catálogos son los de las tablas 11 (instituciones) y 12 (formas de pago). */
  private async obtenerCodigosApv(apvs: readonly ApvFicha[]): Promise<CodigosApv> {
    if (apvs.length === 0) return { instituciones: new Map(), formasPago: new Map() };
    const [instituciones, formasPago] = await Promise.all([
      this.supabase
        .from('institucion_apv')
        .select('*'),
      this.supabase
        .from('forma_pago_apv')
        .select('*'),
    ]);
    const error = instituciones.error ?? formasPago.error;
    if (error) lanzarErrorSupabaseRepositorio(error, 'consultar las instituciones de APV');
    return {
      instituciones: new Map(
        (instituciones.data ?? []).map((fila) => [fila.id_institucion_apv, fila.codigo]),
      ),
      formasPago: new Map(
        (formasPago.data ?? []).map((fila) => [fila.id_forma_pago_apv, fila.codigo]),
      ),
    };
  }

  /** Condiciones activas del contrato, las mismas que lee el motor desde la ficha. */
  private async obtenerCondicionesPorContrato(
    idsContrato: readonly number[],
  ): Promise<Map<number, Set<string>>> {
    const porContrato = new Map<number, Set<string>>();
    if (idsContrato.length === 0) return porContrato;
    const [tipos, filas] = await Promise.all([
      this.supabase.from('tipo_condicion_trabajador').select('*'),
      this.supabase
        .from('persona_condicion_trabajador')
        .select('id_contrato, id_tipo_condicion_trabajador')
        .in('id_contrato', [...new Set(idsContrato)])
        .eq('activa', true),
    ]);
    const error = tipos.error ?? filas.error;
    if (error) lanzarErrorSupabaseRepositorio(error, 'consultar las condiciones de los trabajadores');

    const codigos = new Map(
      (tipos.data ?? []).map((tipo) => [tipo.id_tipo_condicion_trabajador, tipo.codigo]),
    );
    for (const fila of filas.data ?? []) {
      const codigo = codigos.get(fila.id_tipo_condicion_trabajador);
      if (fila.id_contrato == null || !codigo) continue;
      const actuales = porContrato.get(fila.id_contrato) ?? new Set<string>();
      porContrato.set(fila.id_contrato, actuales.add(codigo));
    }
    return porContrato;
  }

  /** Mutual desde la empresa, igual que el motor: sin mutual vigente cotiza en el ISL. */
  private async obtenerCodigoMutual(periodo: string): Promise<string | null> {
    const empresa = await this.empresaActiva.asegurarCargada();
    const datos = empresa ? await this.empresas.obtenerDatosLey16744(empresa.idEmpresa) : null;
    if (!datos) return null;
    const vigente = resolveEmpresaMutualSnapshot(datos, periodo);
    if (!vigente) return '00';
    if (vigente.idOrganismoAdministradorLey16744 == null) return null;

    const { data: mutual, error } = await this.supabase
      .from('organismo_administrador_ley_16744')
      .select('codigo')
      .eq('id_organismo_administrador_ley_16744', vigente.idOrganismoAdministradorLey16744)
      .maybeSingle();
    if (error) lanzarErrorSupabaseRepositorio(error, 'consultar la mutual');
    return mapearCodigoMutualPrevired(mutual?.codigo ?? null);
  }

  async obtenerParametrosEmpresaPrevired(periodo: string): Promise<PreviredDatosEmpresa> {
    const { data: params, error: paramsError } = await this.supabase
      .from('parametros_empresa_mes')
      .select('id_ccaf_entidad, observacion_reconciliacion')
      .eq('periodo', periodo.trim())
      .maybeSingle();

    if (paramsError && !esTablaInexistente(paramsError)) {
      lanzarErrorSupabaseRepositorio(paramsError, 'consultar los parámetros de la empresa');
    }

    // Sin caja solo si la empresa lo confirmó en el mes: un mes sin confirmar no se declara así.
    let codigoCcaf: string | null =
      params?.observacion_reconciliacion === OBSERVACION_SIN_CAJA ? '00' : null;
    if (params?.id_ccaf_entidad != null) {
      const { data: ccaf, error: ccafError } = await this.supabase
        .from('ccaf_entidad')
        .select('codigo')
        .eq('id_ccaf_entidad', params.id_ccaf_entidad)
        .maybeSingle();
      if (ccafError) lanzarErrorSupabaseRepositorio(ccafError, 'consultar la caja de compensación');
      codigoCcaf = mapearCodigoCcafPrevired(ccaf?.codigo ?? null);
    }

    const codigoMutual = await this.obtenerCodigoMutual(periodo.trim());

    return { codigoCcaf, codigoMutual };
  }

  /** Últimas descargas de una liquidación y el envío anotado, si lo hay. */
  async obtenerExportaciones(
    idLiquidacionPeriodo: number,
  ): Promise<ExportacionesLiquidacion<PreviredExportacionRegistro>> {
    const { data, error } = await this.supabase
      .from('nomina_previred_exportacion')
      .select('*')
      .eq('id_liquidacion_periodo', idLiquidacionPeriodo)
      .order('exportado_en', { ascending: false })
      .limit(EXPORTACIONES_POR_CONSULTA);

    if (error) {
      if (esTablaInexistente(error)) {
        return { registro: null, archivo: null, envio: null, tablaDesplegada: false };
      }
      lanzarErrorSupabaseRepositorio(error, 'consultar el historial de exportación Previred');
    }

    return resumirExportaciones(
      (data ?? []).map(mapExportacionRow),
      'archivo_oficial_105_posicion',
    );
  }

  /** Cuáles de estas liquidaciones tienen su envío anotado; `null` si no hay historial. */
  async listarEnviadas(ids: readonly number[]): Promise<ReadonlySet<number> | null> {
    const { data, error } = await leerPorBloques(ids, (bloque, desde, hasta) =>
      this.supabase
        .from('nomina_previred_exportacion')
        .select('id_liquidacion_periodo, metadata')
        .in('id_liquidacion_periodo', bloque)
        .not('metadata->envio', 'is', null)
        .order('id_previred_exportacion', { ascending: true })
        .range(desde, hasta),
    );
    if (error) {
      if (esTablaInexistente(error)) return null;
      lanzarErrorSupabaseRepositorio(error, 'consultar los envíos de Previred');
    }
    return new Set(
      data.filter((fila) => leerEnvio(fila.metadata)).map((fila) => fila.id_liquidacion_periodo),
    );
  }

  async registrarExportacion(
    params: RegistrarExportacionPreviredParams,
  ): Promise<PreviredExportacionRegistro> {
    const { data, error } = await this.supabase.rpc('registrar_exportacion_previred', {
      p_id_liquidacion_periodo: params.idLiquidacionPeriodo,
      p_id_nomina_periodo: params.idNominaPeriodo ?? undefined,
      p_total_lineas: params.totalLineas,
      p_total_trabajadores: params.totalTrabajadores,
      p_conceptos_sin_mapeo: params.conceptosSinMapeo,
      p_conceptos_sin_codigo: params.conceptosSinCodigo,
      p_canal: params.canal,
      p_metadata: (params.metadata ?? {}) as Json,
    });

    if (!error && data) {
      return mapExportacionRow(data as PreviredExportacionRow);
    }

    const rpcMissing =
      error?.code === 'PGRST202'
      || (error?.message ?? '').toLowerCase().includes('could not find the function');

    if (rpcMissing) {
      throw new Error('La exportación no quedó registrada: servicio no desplegado en el entorno.');
    }

    lanzarErrorSupabaseRepositorio(error, 'registrar la exportación Previred');
  }
}

function mapCatalogoRow(row: Pick<CatalogoPreviredRow, 'codigo_lre' | 'codigo_previred' | 'glosa_previred'>): CatalogoPreviredEntrada {
  return {
    codigoLre: row.codigo_lre,
    codigoPrevired: row.codigo_previred,
    glosaPrevired: row.glosa_previred,
  };
}

function mapExportacionRow(row: PreviredExportacionRow): PreviredExportacionRegistro {
  return {
    idPreviredExportacion: row.id_previred_exportacion,
    idLiquidacionPeriodo: row.id_liquidacion_periodo,
    idNominaPeriodo: row.id_nomina_periodo,
    periodo: row.periodo,
    versionLiquidacion: Number(row.version_liquidacion ?? 1),
    usuarioLabel: row.usuario_label,
    canal: row.canal as PreviredCanalExportacion,
    totalLineas: Number(row.total_lineas ?? 0),
    totalTrabajadores: Number(row.total_trabajadores ?? 0),
    conceptosSinMapeo: Number(row.conceptos_sin_mapeo ?? 0),
    conceptosSinCodigo: Number(row.conceptos_sin_codigo ?? 0),
    exportadoEn: row.exportado_en,
    envio: leerEnvio(row.metadata),
  };
}

function esColumnaInexistente(error: {
  code?: string;
  message?: string;
}): boolean {
  const msg = (error.message ?? '').toLowerCase();
  return error.code === '42703' || msg.includes('column') && msg.includes('does not exist');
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
