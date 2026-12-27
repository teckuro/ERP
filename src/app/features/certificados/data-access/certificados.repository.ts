import { Injectable } from '@angular/core';

import {
  lanzarErrorSupabaseRepositorio,
  lanzarSiErrorSupabase,
} from '../../../core/errors/erp-supabase-user-message';
import type { Json } from '../../../core/models/database.types';
import { injectSupabase } from '../../../core/services/supabase.service';
import { leerTodasLasFilas } from '../../../shared/dominio/paginacion';
import type { PedidoCertificado } from '../models/certificado.model';
import type { CertificadoRow, ContratoCertificadoRow } from './certificados.mapper';

const SELECT_CERTIFICADO = 'id_certificado, numero, tipo, destino, nombre, rut, dv, emitido_el';

const SELECT_CONTRATO = `
  id_contrato,
  id_persona,
  fecha_inicio,
  fecha_termino,
  estado,
  persona:persona!inner(rut, dv, nombres, apellido_paterno, apellido_materno)
`;

/** `P0001`: la base ya escribió el motivo para la persona; el resto se traduce. */
function lanzarErrorDeAccion(error: { code?: string; message: string }, contexto: string): never {
  if (error.code === 'P0001') throw new Error(error.message);
  lanzarErrorSupabaseRepositorio(error, contexto);
}

@Injectable({ providedIn: 'root' })
export class CertificadosRepository {
  private readonly supabase = injectSupabase();

  async listar(): Promise<CertificadoRow[]> {
    const { data, error } = await leerTodasLasFilas((desde, hasta) =>
      this.supabase
        .from('certificado_trabajador')
        .select(SELECT_CERTIFICADO)
        .order('numero', { ascending: false })
        .range(desde, hasta)
        .returns<CertificadoRow[]>(),
    );
    lanzarSiErrorSupabase(error, 'cargar los certificados');
    return data;
  }

  async contar(): Promise<number> {
    const { count, error } = await this.supabase
      .from('certificado_trabajador')
      .select('id_certificado', { count: 'exact', head: true });
    lanzarSiErrorSupabase(error, 'contar los certificados');
    return count ?? 0;
  }

  async obtener(id: number): Promise<CertificadoRow & { contenido: Json }> {
    const { data, error } = await this.supabase
      .from('certificado_trabajador')
      .select(`${SELECT_CERTIFICADO}, contenido`)
      .eq('id_certificado', id)
      .returns<(CertificadoRow & { contenido: Json })[]>();
    lanzarSiErrorSupabase(error, 'cargar el certificado');
    const fila = data?.[0];
    if (!fila) throw new Error('No se encontró el certificado.');
    return fila;
  }

  /** Contratos de trabajo ya iniciados, incluidos los terminados. */
  async listarContratos(hoy: string): Promise<ContratoCertificadoRow[]> {
    const { data, error } = await leerTodasLasFilas((desde, hasta) =>
      this.supabase
        .from('contrato')
        .select(SELECT_CONTRATO)
        .eq('relacion_laboral', 'CONTRATO')
        .not('persona.estado', 'in', '(BORRADOR,EN_PROCESO)')
        .or('estado.is.null,estado.neq.PENDIENTE')
        .lte('fecha_inicio', hoy)
        .order('id_contrato')
        .range(desde, hasta)
        .returns<ContratoCertificadoRow[]>(),
    );
    lanzarSiErrorSupabase(error, 'cargar los trabajadores');
    return data;
  }

  async emitir({ idContrato, tipo, destino, dias }: PedidoCertificado): Promise<number> {
    const { data, error } = await this.supabase.rpc('certificado_emitir', {
      p_id_contrato: idContrato,
      p_tipo: tipo,
      p_destino: destino.trim() || null,
      p_dias_vacaciones: tipo === 'vacaciones' ? dias : null,
    });
    if (error) lanzarErrorDeAccion(error, 'emitir el certificado');
    return data;
  }
}
