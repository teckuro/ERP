import { Injectable } from '@angular/core';

import {
  lanzarErrorSupabaseRepositorio,
  lanzarSiErrorSupabase,
} from '../../../core/errors/erp-supabase-user-message';
import { injectSupabase } from '../../../core/services/supabase.service';
import { leerTodasLasFilas } from '../../../shared/dominio/paginacion';
import type { NuevoRecordatorio, Recordatorio } from '../models/vencimiento.model';

const SELECT_RECORDATORIO = `
  id_recordatorio,
  titulo,
  fecha,
  detalle,
  listo_en
`;

/** `P0001`: la base ya escribió el motivo para la persona; el resto se traduce. */
function lanzarErrorDeAccion(error: { code?: string; message: string }, contexto: string): never {
  if (error.code === 'P0001') throw new Error(error.message);
  lanzarErrorSupabaseRepositorio(error, contexto);
}

@Injectable({ providedIn: 'root' })
export class RecordatoriosRepository {
  private readonly supabase = injectSupabase();

  async listar(): Promise<Recordatorio[]> {
    const { data, error } = await leerTodasLasFilas((desde, hasta) =>
      this.supabase
        .from('recordatorio')
        .select(SELECT_RECORDATORIO)
        .order('id_recordatorio')
        .range(desde, hasta),
    );
    lanzarSiErrorSupabase(error, 'cargar los recordatorios');
    return data.map((fila) => ({
      id: fila.id_recordatorio,
      titulo: fila.titulo,
      fecha: fila.fecha,
      detalle: fila.detalle,
      listo: fila.listo_en !== null,
    }));
  }

  async crear({ titulo, fecha, detalle }: NuevoRecordatorio): Promise<void> {
    const { error } = await this.supabase.rpc('recordatorio_crear', {
      p_titulo: titulo.trim(),
      p_fecha: fecha,
      p_detalle: detalle.trim() || null,
    });
    if (error) lanzarErrorDeAccion(error, 'crear el recordatorio');
  }

  async marcar(id: number, listo: boolean): Promise<void> {
    const { error } = await this.supabase.rpc('recordatorio_marcar', { p_id: id, p_listo: listo });
    if (error) lanzarErrorDeAccion(error, 'guardar el recordatorio');
  }

  async eliminar(id: number): Promise<void> {
    const { error } = await this.supabase.rpc('recordatorio_eliminar', { p_id: id });
    if (error) lanzarErrorDeAccion(error, 'eliminar el recordatorio');
  }
}
