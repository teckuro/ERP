import { Injectable } from '@angular/core';

import {
  lanzarErrorSupabaseRepositorio,
  lanzarSiErrorSupabase,
} from '../../../core/errors/erp-supabase-user-message';
import { injectSupabase } from '../../../core/services/supabase.service';
import { leerTodasLasFilas } from '../../../shared/dominio/paginacion';
import type { Comprobaciones, Firma, GuardarFiniquito, Pago } from '../models/finiquito.model';
import type { ConceptoLiquidado } from '../rules/meses-base.rules';
import {
  mapDatosToRpc,
  type ContratoRow,
  type FiniquitoRow,
  type HistorialRow,
} from './finiquitos.mapper';

const SELECT_CONTRATO = `
  id_contrato,
  id_persona,
  id_sucursal,
  fecha_inicio,
  fecha_termino,
  causal_termino_lre,
  codigo_tipo_contrato,
  casa_particular_modalidad,
  casa_particular_labores,
  casa_particular_domicilio_especifico,
  casa_particular_asistencia_cuidado,
  persona:persona!inner(rut, dv, nombres, apellido_paterno, apellido_materno)
`;
const SELECT_FINIQUITO = `
  id_finiquito,
  id_contrato,
  estado,
  causal,
  termino,
  aviso_anticipado,
  fecha_pago_prevista,
  saldo_vacaciones,
  remuneracion_vacaciones,
  remuneracion_vacaciones_manual,
  base_indemnizacion,
  base_manual,
  uf,
  uf_periodo,
  aporte_cesantia,
  prestamos,
  otro_pago,
  otro_pago_glosa,
  id_liquidacion_trabajador,
  liquido_ultimo_mes,
  lineas,
  total_haberes,
  total_descuentos,
  total,
  aviso_enviado,
  cotizaciones_pagadas,
  alimentos_revisado,
  plazo_pago,
  firmado_el,
  firmado_ante,
  reserva_derechos,
  recibe,
  pagado_el,
  forma_pago,
  motivo_anulacion,
  contrato:contrato(
    id_contrato,
    id_persona,
    id_sucursal,
    fecha_inicio,
    fecha_termino,
    causal_termino_lre,
    codigo_tipo_contrato,
    casa_particular_modalidad,
    casa_particular_labores,
    casa_particular_domicilio_especifico,
    casa_particular_asistencia_cuidado,
    persona:persona(rut, dv, nombres, apellido_paterno, apellido_materno)
  )
`;

const SELECT_HISTORIAL = `
  id_historial,
  accion,
  creado_en,
  usuario_nombre
`;
const SELECT_CONCEPTO = `
  id_liquidacion_trabajador,
  tipo,
  codigo,
  codigo_lre,
  nombre,
  monto
`;

export interface LiquidacionContratoRow {
  idLiquidacionTrabajador: number;
  idLiquidacionPeriodo: number;
  idPersona: number | null;
  nombre: string;
  diasTrabajados: number | null;
  liquido: number;
  /** Sin pagar y en un estado que el finiquito puede incluir. */
  incluible: boolean;
  conceptos: ConceptoLiquidado[];
}

/** Lo que identifica las liquidaciones de un contrato. */
export interface ContratoLiquidado {
  idContrato: number;
  idPersona: number;
  inicio: string;
  fechaTermino: string | null;
}

export interface VersionLiquidada {
  idLiquidacionPeriodo: number;
  /** `AAAA-MM`. */
  periodo: string;
}

/** La nómina no siempre guarda el contrato: sin él, basta que el mes sea del contrato. */
function esDelContrato(
  idContrato: number | null,
  periodo: string | undefined,
  contrato: ContratoLiquidado,
): boolean {
  if (idContrato !== null) return idContrato === contrato.idContrato;
  if (!periodo || periodo < contrato.inicio.slice(0, 7)) return false;
  return !contrato.fechaTermino || periodo <= contrato.fechaTermino.slice(0, 7);
}

/** `P0001`: la base ya escribió el motivo para la persona; el resto se traduce. */
function lanzarErrorDeAccion(error: { code?: string; message: string }, contexto: string): never {
  if (error.code === 'P0001') throw new Error(error.message);
  lanzarErrorSupabaseRepositorio(error, contexto);
}

@Injectable({ providedIn: 'root' })
export class FiniquitosRepository {
  private readonly supabase = injectSupabase();

  /** Contratos de trabajo de personas activas sin término o con término desde `desde`. */
  async listarContratos(desde: string): Promise<ContratoRow[]> {
    const { data, error } = await leerTodasLasFilas((primera, ultima) =>
      this.supabase
        .from('contrato')
        .select(SELECT_CONTRATO)
        .eq('relacion_laboral', 'CONTRATO')
        .eq('persona.estado', 'ACTIVO')
        .or(`fecha_termino.is.null,fecha_termino.gte.${desde}`)
        .order('id_contrato')
        .range(primera, ultima)
        .returns<ContratoRow[]>(),
    );
    lanzarSiErrorSupabase(error, 'cargar los trabajadores');
    return data;
  }

  async listarFiniquitos(): Promise<FiniquitoRow[]> {
    const { data, error } = await leerTodasLasFilas((desde, hasta) =>
      this.supabase
        .from('finiquito_contrato')
        .select(SELECT_FINIQUITO)
        .order('id_finiquito')
        .range(desde, hasta)
        .returns<FiniquitoRow[]>(),
    );
    lanzarSiErrorSupabase(error, 'cargar los finiquitos');
    return data;
  }

  async listarHistorial(idFiniquito: number): Promise<HistorialRow[]> {
    const { data, error } = await this.supabase
      .from('finiquito_historial')
      .select(SELECT_HISTORIAL)
      .eq('id_finiquito', idFiniquito)
      .order('id_historial', { ascending: false });
    lanzarSiErrorSupabase(error, 'cargar el historial');
    return data ?? [];
  }

  /** Horas de la remuneración vigente más reciente del contrato. */
  async horasSemanales(idContrato: number): Promise<number | null> {
    const { data, error } = await this.supabase
      .from('remuneracion')
      .select('horas_semanales')
      .eq('id_contrato', idContrato)
      .order('vigencia_inicio', { ascending: false })
      .limit(1);
    lanzarSiErrorSupabase(error, 'cargar la jornada');
    return data?.[0]?.horas_semanales ?? null;
  }

  /** Liquidaciones del contrato en esas versiones, con sus conceptos. */
  async listarLiquidaciones(
    contrato: ContratoLiquidado,
    versiones: readonly VersionLiquidada[],
  ): Promise<LiquidacionContratoRow[]> {
    if (!versiones.length) return [];
    const periodos = new Map(versiones.map((v) => [v.idLiquidacionPeriodo, v.periodo]));
    const { data, error } = await this.supabase
      .from('nomina_liquidacion_trabajador')
      .select(
        'id_liquidacion_trabajador, id_liquidacion_periodo, id_contrato, id_persona, nombre_trabajador, dias_trabajados, liquido_pagar, fecha_pago, estado_revision',
      )
      .eq('id_persona', contrato.idPersona)
      .in('id_liquidacion_periodo', [...periodos.keys()]);
    lanzarSiErrorSupabase(error, 'cargar las liquidaciones');
    const propias = (data ?? []).filter((fila) =>
      esDelContrato(fila.id_contrato, periodos.get(fila.id_liquidacion_periodo), contrato),
    );
    const ids = propias.map((fila) => fila.id_liquidacion_trabajador);
    if (!ids.length) return [];
    const conceptos = await leerTodasLasFilas((desde, hasta) =>
      this.supabase
        .from('nomina_liquidacion_concepto')
        .select(SELECT_CONCEPTO)
        .in('id_liquidacion_trabajador', ids)
        .order('id_liquidacion_concepto')
        .range(desde, hasta),
    );
    lanzarSiErrorSupabase(conceptos.error, 'cargar los conceptos de las liquidaciones');
    return propias.map((fila) => ({
      idLiquidacionTrabajador: fila.id_liquidacion_trabajador,
      idLiquidacionPeriodo: fila.id_liquidacion_periodo,
      idPersona: fila.id_persona,
      nombre: fila.nombre_trabajador,
      diasTrabajados: fila.dias_trabajados === null ? null : Number(fila.dias_trabajados),
      liquido: Number(fila.liquido_pagar),
      incluible:
        fila.fecha_pago === null &&
        ['pendiente_autorizar', 'autorizada'].includes(
          fila.estado_revision ?? 'pendiente_autorizar',
        ),
      conceptos: conceptos.data
        .filter((c) => c.id_liquidacion_trabajador === fila.id_liquidacion_trabajador)
        .map((c) => ({
          tipo: c.tipo,
          codigo: c.codigo,
          codigoLre: c.codigo_lre,
          nombre: c.nombre,
          monto: Number(c.monto),
        })),
    }));
  }

  async guardar({ id, idContrato, datos, totalEsperado }: GuardarFiniquito): Promise<number> {
    const { data, error } = await this.supabase.rpc('finiquito_guardar', {
      p_id_finiquito: id,
      p_id_contrato: idContrato,
      p_datos: mapDatosToRpc(datos),
      p_total_esperado: totalEsperado,
    });
    if (error) lanzarErrorDeAccion(error, 'guardar el finiquito');
    return data.id_finiquito;
  }

  async comprobar(id: number, comprobaciones: Comprobaciones): Promise<void> {
    const { error } = await this.supabase.rpc('finiquito_comprobar', {
      p_id: id,
      p_aviso_enviado: comprobaciones.avisoEnviado,
      p_cotizaciones_pagadas: comprobaciones.cotizacionesPagadas,
      p_alimentos_revisado: comprobaciones.alimentosRevisado,
    });
    if (error) lanzarErrorDeAccion(error, 'guardar la comprobación');
  }

  async aprobar(id: number, totalEsperado: number): Promise<void> {
    const { error } = await this.supabase.rpc('finiquito_aprobar', {
      p_id: id,
      p_total_esperado: totalEsperado,
    });
    if (error) lanzarErrorDeAccion(error, 'aprobar el finiquito');
  }

  async devolver(id: number): Promise<void> {
    const { error } = await this.supabase.rpc('finiquito_devolver', { p_id: id });
    if (error) lanzarErrorDeAccion(error, 'volver a revisión');
  }

  async firmar(id: number, firma: Firma): Promise<void> {
    const { error } = await this.supabase.rpc('finiquito_firmar', {
      p_id: id,
      p_fecha: firma.fecha,
      p_ante: firma.ante,
      p_reserva: firma.reserva || undefined,
      p_recibe: firma.recibe || null,
    });
    if (error) lanzarErrorDeAccion(error, 'registrar la firma');
  }

  async pagar(id: number, pago: Pago): Promise<void> {
    const { error } = await this.supabase.rpc('finiquito_pagar', {
      p_id: id,
      p_fecha: pago.fecha,
      p_forma: pago.forma,
    });
    if (error) lanzarErrorDeAccion(error, 'registrar el pago');
  }

  async anular(id: number, motivo: string): Promise<void> {
    const { error } = await this.supabase.rpc('finiquito_anular', { p_id: id, p_motivo: motivo });
    if (error) lanzarErrorDeAccion(error, 'anular el finiquito');
  }

  async eliminar(id: number): Promise<void> {
    const { error } = await this.supabase.rpc('finiquito_eliminar', { p_id: id });
    if (error) lanzarErrorDeAccion(error, 'eliminar el finiquito');
  }
}
