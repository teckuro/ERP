import { Injectable } from '@angular/core';

import { injectSupabase } from '../../../core/services/supabase.service';
import type { DemoCreada, FormularioDemo } from '../models/demo.model';

/** Rechazo ya redactado para quien pide o abre una demo. */
export class ErrorDemo extends Error {
  constructor(
    mensaje: string,
    /** El enlace venció: hay que pedir otro, no reintentar. */
    readonly enlaceVencido = false,
    /** Ese correo ya tiene una demo abierta: se vuelve a ella con su código. */
    readonly pideCodigo = false,
  ) {
    super(mensaje);
  }
}

interface RespuestaDemo {
  readonly ok?: boolean;
  readonly enlace?: string;
  readonly codigo?: string;
  readonly pase?: string;
}

const SIN_RESPUESTA = 'No pudimos conectarnos. Revise su conexión e intente nuevamente.';

@Injectable({ providedIn: 'root' })
export class DemoRepository {
  private readonly supabase = injectSupabase();

  /**
   * Pide la demo. Devuelve el enlace y el código solo mientras no haya envío de correo; si no, `null`.
   * `sitio` es el campo que las personas no ven.
   */
  async solicitar(datos: FormularioDemo, sitio: string): Promise<DemoCreada | null> {
    const { enlace, codigo } = await this.llamar({
      accion: 'solicitar',
      ...datos,
      sitio,
      conCodigo: true,
    });
    return enlace ? { enlace, codigo: codigo ?? null } : null;
  }

  /** Crea la empresa ficticia, o vuelve a la ya creada, y entrega el pase para iniciar sesión. */
  async abrir(token: string): Promise<string> {
    return this.pedirPase({ accion: 'abrir', token });
  }

  /** Vuelve a una demo ya abierta. */
  async volver(correo: string, codigo: string): Promise<string> {
    return this.pedirPase({ accion: 'volver', correo, codigo });
  }

  private async pedirPase(body: Record<string, unknown>): Promise<string> {
    const { pase } = await this.llamar(body);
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
      cuerpo?.codigo === 'con_codigo',
    );
  }
}
