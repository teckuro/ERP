import { Injectable } from '@angular/core';

import { lanzarErrorSupabaseRepositorio } from '../../../../core/errors/erp-supabase-user-message';
import { injectSupabase } from '../../../../core/services/supabase.service';
import { leerTodasLasFilas } from '../../../../shared/dominio/paginacion';
import type {
  ActualizarNovedadMensualInput,
  CambiarEstadoNovedadMensualInput,
  CrearNovedadMensualInput,
  EstadoInicialNovedad,
  NovedadMensual,
  NovedadMensualEstado,
} from '../models/novedad-mensual.model';
import {
  mapActualizarNovedadMensualToUpdate,
  mapCrearNovedadMensualToInsert,
  mapRowToNovedadMensual,
} from './novedades-mensuales.mapper';

const SELECT_NOVEDAD =
  'id_novedad_remuneracion_periodo, periodo, id_persona, id_contrato, id_concepto, categoria, tipo_movimiento, cantidad, unidad, monto, moneda, origen, fecha_evento, estado, observacion, referencia_externa, codigo_motivo_ausencia, id_licencia, creado_por, aprobado_por, fecha_aprobacion, fecha_creacion, fecha_actualizacion';

@Injectable({ providedIn: 'root' })
export class NovedadesMensualesRepository {
  private readonly supabase = injectSupabase();

  async listarPorPeriodo(periodo: string): Promise<NovedadMensual[]> {
    const { data, error } = await leerTodasLasFilas((desde, hasta) =>
      this.supabase
        .from('novedad_remuneracion_periodo')
        .select(SELECT_NOVEDAD)
        .eq('periodo', periodo.trim())
        .order('id_novedad_remuneracion_periodo', { ascending: true })
        .range(desde, hasta),
    );

    if (error) lanzarErrorSupabaseRepositorio(error, 'listar los movimientos del período');
    return data.map((row) => mapRowToNovedadMensual(row));
  }

  async listarPorPeriodoYPersona(periodo: string, idPersona: number): Promise<NovedadMensual[]> {
    const { data, error } = await this.supabase
      .from('novedad_remuneracion_periodo')
      .select(SELECT_NOVEDAD)
      .eq('periodo', periodo.trim())
      .eq('id_persona', idPersona)
      .order('id_novedad_remuneracion_periodo', { ascending: true });

    if (error) lanzarErrorSupabaseRepositorio(error, 'listar los movimientos del trabajador');
    return (data ?? []).map((row) => mapRowToNovedadMensual(row));
  }

  async obtenerPorId(idNovedad: number): Promise<NovedadMensual | null> {
    const { data, error } = await this.supabase
      .from('novedad_remuneracion_periodo')
      .select(SELECT_NOVEDAD)
      .eq('id_novedad_remuneracion_periodo', idNovedad)
      .maybeSingle();

    if (error) lanzarErrorSupabaseRepositorio(error, 'obtener el movimiento');
    return data ? mapRowToNovedadMensual(data) : null;
  }

  /** Nace en su estado inicial con una sola escritura: nunca queda a medio autorizar. */
  async crear(
    input: CrearNovedadMensualInput,
    inicial?: EstadoInicialNovedad,
  ): Promise<NovedadMensual> {
    const insert = {
      ...mapCrearNovedadMensualToInsert(input),
      ...(inicial ? { estado: inicial.estado } : {}),
      ...(inicial?.estado === 'aprobada'
        ? { aprobado_por: inicial.aprobadoPor, fecha_aprobacion: new Date().toISOString() }
        : {}),
    };
    const { data, error } = await this.supabase
      .from('novedad_remuneracion_periodo')
      .insert(insert)
      .select(SELECT_NOVEDAD)
      .single();

    if (error) lanzarErrorSupabaseRepositorio(error, 'crear el movimiento');
    return mapRowToNovedadMensual(data);
  }

  async actualizar(idNovedad: number, input: ActualizarNovedadMensualInput): Promise<NovedadMensual> {
    const patch = mapActualizarNovedadMensualToUpdate(input);
    const { data, error } = await this.supabase
      .from('novedad_remuneracion_periodo')
      .update(patch)
      .eq('id_novedad_remuneracion_periodo', idNovedad)
      .select(SELECT_NOVEDAD)
      .single();

    if (error) lanzarErrorSupabaseRepositorio(error, 'actualizar el movimiento');
    return mapRowToNovedadMensual(data);
  }

  async cambiarEstado(
    idNovedad: number,
    estado: NovedadMensualEstado,
    metadata: Omit<CambiarEstadoNovedadMensualInput, 'idNovedad' | 'estado'> = {},
  ): Promise<NovedadMensual> {
    const fechaActualizacion = new Date().toISOString();
    const patch = {
      estado,
      fecha_actualizacion: fechaActualizacion,
      observacion: metadata.observacion?.trim() ? metadata.observacion.trim() : undefined,
      aprobado_por: undefined as string | null | undefined,
      fecha_aprobacion: undefined as string | null | undefined,
    };

    if (estado === 'aprobada' || estado === 'incorporada_a_pre_nomina' || estado === 'calculada') {
      patch.aprobado_por = metadata.aprobadoPor ?? null;
      patch.fecha_aprobacion = fechaActualizacion;
    }

    const { data, error } = await this.supabase
      .from('novedad_remuneracion_periodo')
      .update(patch)
      .eq('id_novedad_remuneracion_periodo', idNovedad)
      .select(SELECT_NOVEDAD)
      .single();

    if (error) lanzarErrorSupabaseRepositorio(error, 'cambiar el estado del movimiento');
    return mapRowToNovedadMensual(data);
  }

  async anular(idNovedad: number, observacion?: string | null): Promise<NovedadMensual> {
    return this.cambiarEstado(idNovedad, 'anulada', { observacion });
  }

  async eliminarSoloBorrador(idNovedad: number): Promise<void> {
    const { data, error } = await this.supabase
      .from('novedad_remuneracion_periodo')
      .delete()
      .eq('id_novedad_remuneracion_periodo', idNovedad)
      .eq('estado', 'borrador')
      .select('id_novedad_remuneracion_periodo');

    if (error) lanzarErrorSupabaseRepositorio(error, 'eliminar el borrador');
    // RLS descarta filas sin dar error: sin filas devueltas, no se borró nada.
    if (!data?.length) {
      throw new Error(
        'El movimiento no se eliminó: ya no está en borrador o no tiene permiso para eliminarlo.',
      );
    }
  }
}
