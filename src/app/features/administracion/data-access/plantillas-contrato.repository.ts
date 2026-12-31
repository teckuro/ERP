import { Injectable } from '@angular/core';

import { lanzarErrorSupabaseRepositorio } from '../../../core/errors/erp-supabase-user-message';
import { injectSupabase } from '../../../core/services/supabase.service';
import type {
  Clausula,
  PlantillasEmpresa,
  TipoPlantilla,
} from '../models/plantilla-contrato.model';

/** `P0001`: la base ya escribió el motivo para la persona; el resto se traduce. */
function lanzarErrorDeAccion(error: { code?: string; message: string }, contexto: string): never {
  if (error.code === 'P0001') throw new Error(error.message);
  lanzarErrorSupabaseRepositorio(error, contexto);
}

/** Textos de los contratos (CON-01). La base solo los entrega a un administrador del sistema. */
@Injectable({ providedIn: 'root' })
export class PlantillasContratoRepository {
  private readonly supabase = injectSupabase();

  async listar(): Promise<PlantillasEmpresa> {
    const { data, error } = await this.supabase.rpc('contrato_plantilla_listar');
    if (error) lanzarErrorDeAccion(error, 'cargar las plantillas de contrato');
    const respuesta: unknown = data;
    return respuesta as PlantillasEmpresa;
  }

  async guardar(
    tipo: TipoPlantilla,
    version: number,
    clausulas: readonly Clausula[],
  ): Promise<void> {
    const { error } = await this.supabase.rpc('contrato_plantilla_guardar', {
      p_tipo: tipo,
      p_version: version,
      p_clausulas: [...clausulas],
    });
    if (error) lanzarErrorDeAccion(error, 'guardar la plantilla');
  }

  async revisar(tipo: TipoPlantilla, version: number, revisor: string): Promise<void> {
    const { error } = await this.supabase.rpc('contrato_plantilla_revisar', {
      p_tipo: tipo,
      p_version: version,
      p_revisor: revisor,
    });
    if (error) lanzarErrorDeAccion(error, 'guardar la revisión');
  }

  async exigirRevision(exigir: boolean): Promise<void> {
    const { error } = await this.supabase.rpc('contrato_plantilla_exigir', { p_exigir: exigir });
    if (error) lanzarErrorDeAccion(error, 'cambiar la exigencia de revisión');
  }
}
