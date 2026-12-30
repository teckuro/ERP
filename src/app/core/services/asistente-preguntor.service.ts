import { Injectable } from '@angular/core';

import { getAppConfig } from '../../config/runtime-config';
import { injectSupabase } from './supabase.service';

export type PreguntorRespuesta = {
  respuesta: string;
};

export class AsistentePreguntorError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'AsistentePreguntorError';
  }
}

const DEFAULT_FUNCTION_NAME = 'super-service';

@Injectable({ providedIn: 'root' })
export class AsistentePreguntorService {
  private readonly supabase = injectSupabase();

  private functionName(): string {
    return getAppConfig().asistentePreguntorFunction ?? DEFAULT_FUNCTION_NAME;
  }

  async consultar(pregunta: string): Promise<string> {
    const texto = pregunta.trim();
    if (!texto) {
      throw new AsistentePreguntorError('Escriba una pregunta.');
    }

    const { data: { session } } = await this.supabase.auth.getSession();
    if (!session?.access_token) {
      throw new AsistentePreguntorError('Debe iniciar sesión para usar el asistente.');
    }

    const { data, error } = await this.supabase.functions.invoke<PreguntorRespuesta>(
      this.functionName(),
      { body: { pregunta: texto } },
    );

    if (error) {
      throw new AsistentePreguntorError(
        await this.mensajeDesdeError(error),
        error.context?.status,
      );
    }

    const respuesta = data?.respuesta?.trim() ?? '';
    if (!respuesta) {
      throw new AsistentePreguntorError('El asistente no entregó una respuesta. Intente de nuevo.');
    }

    return respuesta;
  }

  /** Solo se muestra el detalle de un rechazo (4xx), que viene escrito para la persona (T-3). */
  private async mensajeDesdeError(error: { context?: unknown }): Promise<string> {
    const response = error.context instanceof Response ? error.context : null;
    if (response?.status === 401) return 'Su sesión venció. Ingrese de nuevo.';

    if (response && response.status >= 400 && response.status < 500 && response.status !== 404) {
      try {
        const body = (await response.clone().json()) as { error?: string } | null;
        if (body?.error) return body.error;
      } catch {
        // Sin cuerpo legible: se usa el mensaje general.
      }
    }

    return 'El asistente no está disponible. Espere un momento e intente de nuevo.';
  }
}
