import { Injectable } from '@angular/core';

import {
  lanzarErrorSupabaseRepositorio,
  lanzarSiErrorSupabase,
} from '../../../core/errors/erp-supabase-user-message';
import type { Json } from '../../../core/models/database.types';
import { injectSupabase } from '../../../core/services/supabase.service';
import type {
  ContratoEmitido,
  DatosContrato,
  HojaContrato,
  TipoContratoDocumento,
  VistaContrato,
} from '../models/contrato-documento.model';

const SELECT_CONTRATO =
  'id_contrato_documento, numero, id_contrato, id_persona, tipo, emitido_el, fecha, firmado_el, registrado_el, firmar_hasta, creado_por_nombre, firmado:documento_trabajador(ruta)';

interface ContratoRow {
  id_contrato_documento: number;
  numero: number;
  id_contrato: number;
  id_persona: number;
  tipo: string;
  emitido_el: string;
  fecha: string;
  firmado_el: string | null;
  registrado_el: string | null;
  firmar_hasta: string;
  creado_por_nombre: string | null;
  firmado: { ruta: string } | null;
}

/** `P0001`: la base ya escribió el motivo para la persona; el resto se traduce. */
function lanzarErrorDeAccion(error: { code?: string; message: string }, contexto: string): never {
  if (error.code === 'P0001') throw new Error(error.message);
  lanzarErrorSupabaseRepositorio(error, contexto);
}

/** Contratos de trabajo en papel (CON-01). El texto lo arma siempre la base. */
@Injectable({ providedIn: 'root' })
export class ContratosDocumentoRepository {
  private readonly supabase = injectSupabase();

  /** Los que no están anulados, el más nuevo primero. */
  async listar(idPersona: number): Promise<ContratoEmitido[]> {
    const { data, error } = await this.supabase
      .from('contrato_documento')
      .select(SELECT_CONTRATO)
      .eq('id_persona', idPersona)
      .is('anulado_en', null)
      .order('numero', { ascending: false })
      .returns<ContratoRow[]>();
    lanzarSiErrorSupabase(error, 'cargar los contratos');
    return (data ?? []).map((fila) => ({
      id: fila.id_contrato_documento,
      numero: fila.numero,
      idContrato: fila.id_contrato,
      idPersona: fila.id_persona,
      tipo: fila.tipo as TipoContratoDocumento,
      emitidoEl: fila.emitido_el,
      fecha: fila.fecha,
      seFirmo: fila.firmado_el !== null,
      registradoEl: fila.registrado_el,
      firmarHasta: fila.firmar_hasta,
      emitidoPor: fila.creado_por_nombre?.trim() ?? '',
      rutaFirmado: fila.firmado?.ruta ?? null,
    }));
  }

  async hoja(id: number): Promise<HojaContrato> {
    const { data, error } = await this.supabase
      .from('contrato_documento')
      .select('contenido')
      .eq('id_contrato_documento', id)
      .returns<{ contenido: Json }[]>();
    lanzarSiErrorSupabase(error, 'cargar el contrato');
    const contenido: unknown = data?.[0]?.contenido;
    if (!contenido) throw new Error('No se encontró el contrato.');
    return contenido as HojaContrato;
  }

  /** Sin `datos`, la base propone los de la ficha o los del último contrato anulado. */
  async vista(idContrato: number, datos: DatosContrato | null): Promise<VistaContrato> {
    const { data, error } = await this.supabase.rpc('contrato_documento_vista', {
      p_id_contrato: idContrato,
      p_datos: datos,
    });
    if (error) lanzarErrorDeAccion(error, 'preparar el contrato');
    const vista: unknown = data;
    return vista as VistaContrato;
  }

  async emitir(idContrato: number, datos: DatosContrato): Promise<number> {
    const { data, error } = await this.supabase.rpc('contrato_documento_emitir', {
      p_id_contrato: idContrato,
      p_datos: datos,
    });
    if (error) lanzarErrorDeAccion(error, 'emitir el contrato');
    return data;
  }

  async firmar(id: number, idDocumento: number): Promise<void> {
    const { error } = await this.supabase.rpc('contrato_documento_firmar', {
      p_id: id,
      p_id_documento: idDocumento,
    });
    if (error) lanzarErrorDeAccion(error, 'guardar la copia firmada');
  }

  /** Constancia de que se registró en el sitio de la Dirección del Trabajo, o que no. */
  async registrar(id: number, registrado: boolean): Promise<void> {
    const { error } = await this.supabase.rpc('contrato_documento_registrar', {
      p_id: id,
      p_registrado: registrado,
    });
    if (error) lanzarErrorDeAccion(error, 'marcar el registro');
  }

  async anular(id: number, motivo: string): Promise<void> {
    const { error } = await this.supabase.rpc('contrato_documento_anular', {
      p_id: id,
      p_motivo: motivo,
    });
    if (error) lanzarErrorDeAccion(error, 'anular el contrato');
  }
}
