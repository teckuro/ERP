import { Injectable } from '@angular/core';

import { lanzarErrorSupabaseRepositorio } from '../../../core/errors/erp-supabase-user-message';
import { injectSupabase } from '../../../core/services/supabase.service';
import { leerTodasLasFilas } from '../../../shared/dominio/paginacion';
import type {
  GuardarLicenciaMedicaInput,
  LicenciaMedica,
  LicenciaMedicaIngresoCorreo,
  NovedadDeLicencia,
} from '../models/licencia-medica.model';
import {
  mapGuardarLicenciaToRpc,
  mapRowToLicenciaIngreso,
  mapRowToLicenciaMedica,
  type LicenciaMedicaRow,
} from './licencias-medicas.mapper';

const SELECT_LICENCIA = `
  id_licencia,
  id_empresa,
  id_persona,
  id_contrato,
  folio,
  tipo,
  fecha_inicio,
  fecha_termino,
  dias,
  estado,
  monto_subsidio,
  observacion,
  origen,
  id_ingreso,
  fecha_creacion,
  persona:persona (
    rut,
    nombres,
    apellido_paterno,
    apellido_materno
  )
`;

@Injectable({ providedIn: 'root' })
export class LicenciasMedicasRepository {
  private readonly supabase = injectSupabase();

  async listar(filtros?: {
    estado?: string | null;
    desde?: string | null;
    hasta?: string | null;
    /** Solo las que terminan desde esa fecha, leídas por páginas. */
    terminaDesde?: string | null;
  }): Promise<LicenciaMedica[]> {
    if (filtros?.terminaDesde) return this.listarVigentesDesde(filtros.terminaDesde);
    const { data, error } = await this.supabase.rpc('listar_licencias_medicas', {
      p_estado: filtros?.estado ?? undefined,
      p_desde: filtros?.desde ?? undefined,
      p_hasta: filtros?.hasta ?? undefined,
    });

    if (error) {
      lanzarErrorSupabaseRepositorio(error, 'listar licencias médicas');
    }

    const ids = (data ?? []).map((row: LicenciaMedicaRow) => row.id_licencia);
    if (!ids.length) {
      return [];
    }

    const { data: enriched, error: enrichError } = await this.supabase
      .from('licencia_medica')
      .select(SELECT_LICENCIA)
      .in('id_licencia', ids)
      .order('fecha_creacion', { ascending: false });

    if (enrichError) {
      lanzarErrorSupabaseRepositorio(enrichError, 'cargar licencias médicas');
    }

    return (enriched ?? []).map((row) => mapRowToLicenciaMedica(row as LicenciaMedicaRow));
  }

  private async listarVigentesDesde(fecha: string): Promise<LicenciaMedica[]> {
    const { data, error } = await leerTodasLasFilas((desde, hasta) =>
      this.supabase
        .from('licencia_medica')
        .select(SELECT_LICENCIA)
        .gte('fecha_termino', fecha)
        .order('fecha_creacion', { ascending: false })
        .order('id_licencia', { ascending: false })
        .range(desde, hasta),
    );
    if (error) lanzarErrorSupabaseRepositorio(error, 'cargar licencias médicas');
    return data.map((row) => mapRowToLicenciaMedica(row as LicenciaMedicaRow));
  }

  async obtener(idLicencia: number): Promise<LicenciaMedica | null> {
    const { data, error } = await this.supabase
      .from('licencia_medica')
      .select(SELECT_LICENCIA)
      .eq('id_licencia', idLicencia)
      .maybeSingle();

    if (error) {
      lanzarErrorSupabaseRepositorio(error, 'consultar la licencia médica');
    }
    return data ? mapRowToLicenciaMedica(data as LicenciaMedicaRow) : null;
  }

  async guardar(input: GuardarLicenciaMedicaInput): Promise<LicenciaMedica> {
    const { data, error } = await this.supabase.rpc(
      'guardar_licencia_medica',
      mapGuardarLicenciaToRpc(input),
    );

    if (error) {
      lanzarErrorSupabaseRepositorio(error, 'guardar la licencia médica');
    }

    const guardada = await this.obtener((data as LicenciaMedicaRow).id_licencia);
    if (!guardada) {
      throw new Error('No fue posible recuperar la licencia médica guardada.');
    }
    return guardada;
  }

  async confirmar(idLicencia: number): Promise<LicenciaMedica> {
    const { data, error } = await this.supabase.rpc('confirmar_licencia_medica', {
      p_id_licencia: idLicencia,
    });

    if (error) {
      lanzarErrorSupabaseRepositorio(error, 'confirmar la licencia médica');
    }

    const confirmada = await this.obtener((data as LicenciaMedicaRow).id_licencia);
    if (!confirmada) {
      throw new Error('No fue posible recuperar la licencia médica confirmada.');
    }
    return confirmada;
  }

  async marcarVinculadaNomina(idLicencia: number): Promise<LicenciaMedica> {
    const { data, error } = await this.supabase.rpc('marcar_licencia_medica_vinculada_nomina', {
      p_id_licencia: idLicencia,
    });

    if (error) {
      lanzarErrorSupabaseRepositorio(error, 'vincular la licencia con la nómina');
    }

    const actualizada = await this.obtener((data as LicenciaMedicaRow).id_licencia);
    if (!actualizada) {
      throw new Error('No fue posible recuperar la licencia médica actualizada.');
    }
    return actualizada;
  }

  async obtenerIngreso(idIngreso: number): Promise<LicenciaMedicaIngresoCorreo | null> {
    const { data, error } = await this.supabase
      .from('licencia_medica_ingreso_correo')
      .select('id_ingreso, remitente, asunto, cuerpo_texto, recibido_en')
      .eq('id_ingreso', idIngreso)
      .maybeSingle();

    if (error) {
      lanzarErrorSupabaseRepositorio(error, 'consultar el ingreso por correo');
    }
    return data ? mapRowToLicenciaIngreso(data) : null;
  }

  /** Movimientos que siguen contando: los anulados quedan solo como historial. */
  async listarNovedadesVigentes(idLicencia: number): Promise<NovedadDeLicencia[]> {
    const { data, error } = await this.supabase
      .from('novedad_remuneracion_periodo')
      .select(
        'id_novedad_remuneracion_periodo, periodo, id_persona, cantidad, fecha_evento, codigo_motivo_ausencia, estado',
      )
      .eq('id_licencia', idLicencia)
      .neq('estado', 'anulada');

    if (error) {
      lanzarErrorSupabaseRepositorio(error, 'listar movimientos vinculados');
    }

    return (data ?? []).map((row) => ({
      idNovedad: row.id_novedad_remuneracion_periodo,
      periodo: String(row.periodo).trim(),
      idPersona: row.id_persona,
      cantidad: row.cantidad == null ? null : Number(row.cantidad),
      fechaEvento: row.fecha_evento,
      codigoMotivoAusencia: row.codigo_motivo_ausencia,
      estado: row.estado,
    }));
  }
}
