import { Injectable } from '@angular/core';

import {
  lanzarErrorSupabaseRepositorio,
  lanzarSiErrorSupabase,
} from '../../../core/errors/erp-supabase-user-message';
import { injectSupabase } from '../../../core/services/supabase.service';
import type {
  CambioDocumento,
  DocumentoTrabajador,
  FormatoDocumento,
  NuevoDocumento,
  TipoDocumento,
} from '../models/documento-trabajador.model';

const BUCKET = 'documentos-trabajador';
/** Lo justo para que el navegador lo abra: el enlace no sirve después. */
const SEGUNDOS_ENLACE = 60;
const MAX_HISTORICO = 200;

/** `P0001`: la base ya escribió el motivo para la persona; el resto se traduce. */
function lanzarErrorDeAccion(error: { code?: string; message: string }, contexto: string): never {
  if (error.code === 'P0001') throw new Error(error.message);
  lanzarErrorSupabaseRepositorio(error, contexto);
}

@Injectable({ providedIn: 'root' })
export class DocumentosTrabajadorRepository {
  private readonly supabase = injectSupabase();

  async listar(idPersona: number): Promise<DocumentoTrabajador[]> {
    const { data, error } = await this.supabase
      .from('documento_trabajador')
      .select('id_documento,tipo,detalle,vence_el,ruta,formato,bytes,creado_en,creado_por_nombre')
      .eq('id_persona', idPersona)
      .order('creado_en', { ascending: false });
    lanzarSiErrorSupabase(error, 'cargar los documentos');
    return (data ?? []).map((fila) => ({
      id: fila.id_documento,
      tipo: fila.tipo as TipoDocumento,
      detalle: fila.detalle ?? '',
      venceEl: fila.vence_el,
      ruta: fila.ruta,
      formato: fila.formato as FormatoDocumento,
      bytes: fila.bytes,
      creadoEn: fila.creado_en,
      creadoPor: fila.creado_por_nombre ?? '',
    }));
  }

  /** Lo agregado y lo eliminado, lo más reciente primero. */
  async historico(idPersona: number): Promise<CambioDocumento[]> {
    const { data, error } = await this.supabase
      .from('empleado_historial')
      .select('id_historial,datos_antes,datos_despues,usuario,fecha')
      .eq('id_persona', idPersona)
      .eq('tabla_origen', 'documento_trabajador')
      .order('fecha', { ascending: false })
      .order('id_historial', { ascending: false })
      .limit(MAX_HISTORICO);
    lanzarSiErrorSupabase(error, 'cargar el histórico de archivos');
    return (data ?? []).map((fila) => ({
      id: fila.id_historial,
      // Solo lo eliminado queda sin datos posteriores.
      eliminado: fila.datos_despues === null,
      datos: fila.datos_despues ?? fila.datos_antes,
      fecha: fila.fecha,
      usuario: fila.usuario?.trim() ?? '',
    }));
  }

  async subir(ruta: string, archivo: Blob, formato: FormatoDocumento): Promise<void> {
    const { error } = await this.supabase.storage
      .from(BUCKET)
      .upload(ruta, archivo, { contentType: formato, upsert: false });
    lanzarSiErrorSupabase(error, 'subir el archivo');
  }

  async registrar(
    ruta: string,
    { tipo, detalle, venceEl }: Omit<NuevoDocumento, 'archivo'>,
  ): Promise<number> {
    const { data, error } = await this.supabase.rpc('documento_trabajador_registrar', {
      p_ruta: ruta,
      p_tipo: tipo,
      p_detalle: detalle.trim() || null,
      p_vence_el: venceEl,
    });
    if (error) lanzarErrorDeAccion(error, 'guardar el documento');
    return data;
  }

  /** No falla si el archivo ya no estaba: así se puede repetir una eliminación a medias. */
  async borrarArchivo(ruta: string): Promise<void> {
    const { error } = await this.supabase.storage.from(BUCKET).remove([ruta]);
    lanzarSiErrorSupabase(error, 'borrar el archivo');
  }

  async eliminarRegistro(id: number): Promise<void> {
    const { error } = await this.supabase.rpc('documento_trabajador_eliminar', { p_id: id });
    if (error) lanzarErrorDeAccion(error, 'eliminar el documento');
  }

  async enlace(ruta: string): Promise<string> {
    const { data, error } = await this.supabase.storage
      .from(BUCKET)
      .createSignedUrl(ruta, SEGUNDOS_ENLACE);
    if (error || !data) lanzarErrorSupabaseRepositorio(error, 'abrir el documento');
    return data.signedUrl;
  }
}
