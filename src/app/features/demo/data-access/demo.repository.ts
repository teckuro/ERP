import { Injectable } from '@angular/core';

import { injectSupabase } from '../../../core/services/supabase.service';
import type { FormularioDemo } from '../models/demo.model';

/** Rechazo ya redactado para quien pide o abre una demo. */
export class ErrorDemo extends Error {
  constructor(
    mensaje: string,
    /** El enlace venció: hay que pedir otro, no reintentar. */
    readonly enlaceVencido = false,
  ) {
    super(mensaje);
  }
}

interface RespuestaDemo {
  readonly ok?: boolean;
  readonly enlace?: string;
  readonly pase?: string;
}

const SIN_RESPUESTA = 'No pudimos conectarnos. Revise su conexión e intente nuevamente.';

@Injectable({ providedIn: 'root' })
export class DemoRepository {
  private readonly supabase = injectSupabase();

  /**
   * Pide la demo. Devuelve el enlace solo mientras no haya envío de correo; si no, `null`.
   * `sitio` es el campo que las personas no ven.
   */
  async solicitar(datos: FormularioDemo, sitio: string): Promise<string | null> {
    const { enlace } = await this.llamar({ accion: 'solicitar', ...datos, sitio });
    return enlace ?? null;
  }

  /** Crea la empresa ficticia, o vuelve a la ya creada, y entrega el pase para iniciar sesión. */
  async abrir(token: string): Promise<string> {
    const { pase } = await this.llamar({ accion: 'abrir', token });
    if (!pase) throw new ErrorDemo(SIN_RESPUESTA);
    return pase;
  }

  private async llamar(body: Record<string, unknown>): Promise<RespuestaDemo> {
    const { data, error } = await this.supabase.functions.invoke<RespuestaDemo>('demo', { body });
    if (!error && data?.ok) return data;

    // Con respuesta del servidor, el motivo ya viene escrito para la persona.
    const respuesta: unknown = (error as { context?: unknown } | null)?.context;
    const cuerpo =
      respuesta instanceof Response
        ? ((await respuesta.json().catch(() => null)) as {
            error?: unknown;
            codigo?: unknown;
          } | null)
        : null;
    throw new ErrorDemo(
      typeof cuerpo?.error === 'string' ? cuerpo.error : SIN_RESPUESTA,
      cuerpo?.codigo === 'enlace',
    );
  }
}
