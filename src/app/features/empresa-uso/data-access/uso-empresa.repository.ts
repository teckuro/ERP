import { Injectable } from '@angular/core';

import {
  normalizarRespuestasUso,
  type RespuestasUso,
} from '../../../core/empresa-uso/uso-empresa.rules';
import { lanzarSiErrorSupabase } from '../../../core/errors/erp-supabase-user-message';
import { injectSupabase } from '../../../core/services/supabase.service';

@Injectable({ providedIn: 'root' })
export class UsoEmpresaRepository {
  private readonly supabase = injectSupabase();

  /** `null` si la empresa todavía no responde. RLS entrega solo la fila de la propia empresa. */
  async leer(): Promise<RespuestasUso | null> {
    const { data, error } = await this.supabase
      .from('empresa_uso')
      .select('respuestas')
      .maybeSingle();
    lanzarSiErrorSupabase(error, 'cargar lo que usa la empresa');
    return data ? normalizarRespuestasUso(data.respuestas) : null;
  }

  async guardar(respuestas: RespuestasUso): Promise<void> {
    const { error } = await this.supabase.rpc('empresa_uso_guardar', {
      p_respuestas: { ...respuestas },
    });
    lanzarSiErrorSupabase(error, 'guardar lo que usa la empresa');
  }
}
