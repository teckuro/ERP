import { Injectable } from '@angular/core';

import { lanzarSiErrorSupabase } from '../../../core/errors/erp-supabase-user-message';
import type { Json } from '../../../core/models/database.types';
import { injectSupabase } from '../../../core/services/supabase.service';
import type {
  AnexoEmitido,
  DatosAnexo,
  TemaAnexo,
  VistaAnexo,
} from '../models/contrato-anexo.model';
import type { HojaContrato } from '../models/contrato-documento.model';
import { lanzarErrorDeAccion } from './error-accion-contrato';

const SELECT_ANEXO =
  'id_contrato_anexo, numero, id_contrato, id_persona, temas, emitido_el, fecha, rige, firmado_el, registrado_el, creado_por_nombre, firmado:documento_trabajador(ruta)';

interface AnexoRow {
  id_contrato_anexo: number;
  numero: number;
  id_contrato: number;
  id_persona: number;
  temas: string[];
  emitido_el: string;
  fecha: string;
  rige: string;
  firmado_el: string | null;
  registrado_el: string | null;
  creado_por_nombre: string | null;
  firmado: { ruta: string } | null;
}

/** Anexos del contrato de trabajo en papel (CON-03). El texto lo arma siempre la base. */
@Injectable({ providedIn: 'root' })
export class ContratosAnexoRepository {
  private readonly supabase = injectSupabase();

  /** Los que no están anulados, el más nuevo primero. */
  async listar(idPersona: number): Promise<AnexoEmitido[]> {
    const { data, error } = await this.supabase
      .from('contrato_anexo')
      .select(SELECT_ANEXO)
      .eq('id_persona', idPersona)
      .is('anulado_en', null)
      .order('id_contrato_anexo', { ascending: false })
      .returns<AnexoRow[]>();
    lanzarSiErrorSupabase(error, 'cargar los anexos');
    return (data ?? []).map((fila) => ({
      id: fila.id_contrato_anexo,
      numero: fila.numero,
      idContrato: fila.id_contrato,
      idPersona: fila.id_persona,
      temas: fila.temas as TemaAnexo[],
      emitidoEl: fila.emitido_el,
      fecha: fila.fecha,
      rige: fila.rige,
      seFirmo: fila.firmado_el !== null,
      registradoEl: fila.registrado_el,
      emitidoPor: fila.creado_por_nombre?.trim() ?? '',
      rutaFirmado: fila.firmado?.ruta ?? null,
    }));
  }

  async hoja(id: number): Promise<HojaContrato> {
    const { data, error } = await this.supabase
      .from('contrato_anexo')
      .select('contenido')
      .eq('id_contrato_anexo', id)
      .returns<{ contenido: Json }[]>();
    lanzarSiErrorSupabase(error, 'cargar el anexo');
    const contenido: unknown = data?.[0]?.contenido;
    if (!contenido) throw new Error('No se encontró el anexo.');
    return contenido as HojaContrato;
  }

  /** Sin `datos`, la base propone lo que la ficha ya dice distinto de lo firmado. */
  async vista(idContrato: number, datos: DatosAnexo | null): Promise<VistaAnexo> {
    const { data, error } = await this.supabase.rpc('contrato_anexo_vista', {
      p_id_contrato: idContrato,
      p_datos: datos,
    });
    if (error) lanzarErrorDeAccion(error, 'preparar el anexo');
    const vista: unknown = data;
    return vista as VistaAnexo;
  }

  async emitir(idContrato: number, datos: DatosAnexo): Promise<number> {
    const { data, error } = await this.supabase.rpc('contrato_anexo_emitir', {
      p_id_contrato: idContrato,
      p_datos: datos,
    });
    if (error) lanzarErrorDeAccion(error, 'emitir el anexo');
    return data;
  }

  async firmar(id: number, idDocumento: number): Promise<void> {
    const { error } = await this.supabase.rpc('contrato_anexo_firmar', {
      p_id: id,
      p_id_documento: idDocumento,
    });
    if (error) lanzarErrorDeAccion(error, 'guardar la copia firmada');
  }

  /** Constancia de que se registró en el sitio de la Dirección del Trabajo, o que no. */
  async registrar(id: number, registrado: boolean): Promise<void> {
    const { error } = await this.supabase.rpc('contrato_anexo_registrar', {
      p_id: id,
      p_registrado: registrado,
    });
    if (error) lanzarErrorDeAccion(error, 'marcar el registro');
  }

  async anular(id: number, motivo: string): Promise<void> {
    const { error } = await this.supabase.rpc('contrato_anexo_anular', {
      p_id: id,
      p_motivo: motivo,
    });
    if (error) lanzarErrorDeAccion(error, 'anular el anexo');
  }
}
