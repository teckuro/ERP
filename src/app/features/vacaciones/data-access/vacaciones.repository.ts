import { Injectable } from '@angular/core';

import {
  lanzarErrorSupabaseRepositorio,
  lanzarSiErrorSupabase,
} from '../../../core/errors/erp-supabase-user-message';
import { injectSupabase } from '../../../core/services/supabase.service';
import { leerTodasLasFilas } from '../../../shared/dominio/paginacion';
import type {
  CambioDatos,
  NuevoFeriado,
  RegistroVacaciones,
  RespuestaSolicitud,
  ResultadoRegistro,
  RevisionServidor,
  SucursalVacaciones,
} from '../models/vacaciones.model';
import {
  mapDatosToRpc,
  mapRegistroToRpc,
  type ContratoRow,
  type DatosRow,
  type DiasMesRow,
  type FeriadoRow,
  type SolicitudRow,
} from './vacaciones.mapper';

const SELECT_CONTRATO = `
  id_contrato,
  id_sucursal,
  fecha_inicio,
  fecha_termino,
  persona:persona!inner(rut, dv, nombres, apellido_paterno, apellido_materno)
`;
const SELECT_DATOS = `
  id_contrato,
  cuenta_desde,
  dias_anuales,
  saldo_inicial_fecha,
  saldo_inicial_dias,
  meses_otros_empleadores,
  meses_misma_empresa,
  acreditado_el
`;
const SELECT_SOLICITUD = `
  id_solicitud,
  id_contrato,
  desde,
  hasta,
  dias_habiles,
  dias_anticipo,
  acuerdo_anticipo,
  estado,
  comentario,
  motivo,
  solicitada_el,
  comprobante_firmado_el
`;

/** Los ids van en la dirección de la consulta: por bloques para que no se corte. */
const IDS_POR_BLOQUE = 150;

/** `P0001`: la base ya escribió el motivo para la persona; el resto se traduce. */
function lanzarErrorDeAccion(error: { code?: string; message: string }, contexto: string): never {
  if (error.code === 'P0001') throw new Error(error.message);
  lanzarErrorSupabaseRepositorio(error, contexto);
}

@Injectable({ providedIn: 'root' })
export class VacacionesRepository {
  private readonly supabase = injectSupabase();

  /** Contratos de trabajo de personas activas que no han terminado. */
  async listarContratos(hoy: string, idContrato?: number): Promise<ContratoRow[]> {
    const { data, error } = await leerTodasLasFilas((desde, hasta) => {
      const consulta = this.supabase
        .from('contrato')
        .select(SELECT_CONTRATO)
        .eq('relacion_laboral', 'CONTRATO')
        .eq('persona.estado', 'ACTIVO')
        .or(`fecha_termino.is.null,fecha_termino.gte.${hoy}`);
      return (idContrato === undefined ? consulta : consulta.eq('id_contrato', idContrato))
        .order('id_contrato')
        .range(desde, hasta)
        .returns<ContratoRow[]>();
    });
    lanzarSiErrorSupabase(error, 'cargar los trabajadores');
    return data;
  }

  /** Área de cada contrato: su centro de costo más reciente, como en Empleados. */
  async listarAreas(idsContrato: readonly number[]): Promise<Map<number, string>> {
    const areas = new Map<number, string>();
    for (let i = 0; i < idsContrato.length; i += IDS_POR_BLOQUE) {
      const { data, error } = await this.supabase
        .from('contrato_centro_costo')
        .select('id_contrato, centro_costo(nombre)')
        .in('id_contrato', idsContrato.slice(i, i + IDS_POR_BLOQUE))
        .order('id_contrato_centro_costo', { ascending: false });
      lanzarSiErrorSupabase(error, 'cargar las áreas');
      for (const fila of data ?? []) {
        const nombre = fila.centro_costo?.nombre;
        if (nombre && !areas.has(fila.id_contrato)) areas.set(fila.id_contrato, nombre);
      }
    }
    return areas;
  }

  async listarDatos(idContrato?: number): Promise<DatosRow[]> {
    const { data, error } = await leerTodasLasFilas((desde, hasta) => {
      const consulta = this.supabase.from('vacacion_contrato').select(SELECT_DATOS);
      return (idContrato === undefined ? consulta : consulta.eq('id_contrato', idContrato))
        .order('id_contrato')
        .range(desde, hasta);
    });
    lanzarSiErrorSupabase(error, 'cargar los datos de vacaciones');
    return data;
  }

  async listarSolicitudes(idContrato?: number): Promise<SolicitudRow[]> {
    const { data, error } = await leerTodasLasFilas((desde, hasta) => {
      const consulta = this.supabase.from('vacacion_solicitud').select(SELECT_SOLICITUD);
      return (idContrato === undefined ? consulta : consulta.eq('id_contrato', idContrato))
        .order('id_solicitud')
        .range(desde, hasta);
    });
    lanzarSiErrorSupabase(error, 'cargar las solicitudes');
    return data;
  }

  async listarDiasPorMes(desde: string, hasta: string, idContrato?: number): Promise<DiasMesRow[]> {
    const { data, error } = await leerTodasLasFilas((inicio, fin) => {
      const consulta = this.supabase.rpc('vacacion_dias_por_mes', {
        p_desde: desde,
        p_hasta: hasta,
      });
      return (idContrato === undefined ? consulta : consulta.eq('id_contrato', idContrato))
        .order('id_solicitud')
        .order('mes')
        .range(inicio, fin);
    });
    lanzarSiErrorSupabase(error, 'calcular los días tomados');
    return data;
  }

  async listarFeriados(): Promise<FeriadoRow[]> {
    const { data, error } = await leerTodasLasFilas((desde, hasta) =>
      this.supabase
        .from('vacacion_feriado')
        .select('id_feriado, fecha, nombre, id_sucursal')
        .order('fecha')
        .order('id_feriado')
        .range(desde, hasta),
    );
    lanzarSiErrorSupabase(error, 'cargar los feriados de la empresa');
    return data;
  }

  async listarSucursales(): Promise<SucursalVacaciones[]> {
    const { data, error } = await this.supabase
      .from('sucursal')
      .select('id_sucursal, nombre')
      .order('nombre');
    lanzarSiErrorSupabase(error, 'cargar las sucursales');
    return (data ?? []).map((fila) => ({ id: fila.id_sucursal, nombre: fila.nombre }));
  }

  /** Días hábiles y cruces con otras ausencias, sin decir cuáles (dato de salud). */
  async revisar(
    idsContrato: number[],
    desde: string,
    hasta: string,
    idSolicitud?: number,
  ): Promise<RevisionServidor[]> {
    const { data, error } = await this.supabase.rpc('vacacion_revisar', {
      p_ids_contrato: idsContrato,
      p_desde: desde,
      p_hasta: hasta,
      p_id_solicitud: idSolicitud,
    });
    if (error) lanzarErrorDeAccion(error, 'revisar las fechas');
    return (data ?? []).map((fila) => ({
      idContrato: fila.id_contrato,
      otraAusencia: fila.otra_ausencia,
    }));
  }

  async registrar(registro: RegistroVacaciones): Promise<ResultadoRegistro[]> {
    const { data, error } = await this.supabase.rpc(
      'vacacion_registrar',
      mapRegistroToRpc(registro),
    );
    if (error) lanzarErrorDeAccion(error, 'registrar las vacaciones');
    return (data ?? []).map((fila) => ({ idContrato: fila.id_contrato, error: fila.error }));
  }

  async responder(respuesta: RespuestaSolicitud): Promise<void> {
    const { error } = await this.supabase.rpc('vacacion_responder', {
      p_id_solicitud: respuesta.idSolicitud,
      p_aprobar: respuesta.aprobar,
      p_motivo: respuesta.motivo,
      p_dias_anticipo: respuesta.diasAnticipo,
      p_acuerdo_anticipo: respuesta.acuerdoAnticipo,
    });
    if (error) lanzarErrorDeAccion(error, 'responder la solicitud');
  }

  async anular(idSolicitud: number, motivo: string): Promise<void> {
    const { error } = await this.supabase.rpc('vacacion_anular', {
      p_id_solicitud: idSolicitud,
      p_motivo: motivo,
    });
    if (error) lanzarErrorDeAccion(error, 'anular las vacaciones');
  }

  async firmarComprobante(idSolicitud: number, fecha: string): Promise<void> {
    const { error } = await this.supabase.rpc('vacacion_firmar_comprobante', {
      p_id_solicitud: idSolicitud,
      p_fecha: fecha,
    });
    if (error) lanzarErrorDeAccion(error, 'registrar la firma');
  }

  async guardarDatos(cambio: CambioDatos): Promise<void> {
    const { error } = await this.supabase.rpc('vacacion_guardar_datos', mapDatosToRpc(cambio));
    if (error) lanzarErrorDeAccion(error, 'guardar los datos de vacaciones');
  }

  async guardarFeriado(feriado: NuevoFeriado): Promise<void> {
    const { error } = await this.supabase.rpc('vacacion_guardar_feriado', {
      p_fecha: feriado.fecha,
      p_nombre: feriado.nombre,
      p_id_sucursal: feriado.idSucursal ?? undefined,
    });
    if (error) lanzarErrorDeAccion(error, 'guardar el feriado');
  }

  async eliminarFeriado(idFeriado: number): Promise<void> {
    const { error } = await this.supabase.rpc('vacacion_eliminar_feriado', {
      p_id_feriado: idFeriado,
    });
    if (error) lanzarErrorDeAccion(error, 'eliminar el feriado');
  }
}
