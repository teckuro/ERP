import { Injectable, InjectionToken, signal, type Signal } from '@angular/core';

import { getAppConfig } from '../../../config/runtime-config';
import { injectSupabase } from '../../../core/services/supabase.service';
import type { VerificacionCalculoServidor } from '../models/calculo-servidor-verificacion.models';
import type { ComparacionCalculoServidor } from '../rules/calculo-servidor-comparacion.rules';

/** Nombre de la Edge Function que recalcula la nómina en el servidor. */
export const FUNCION_CALCULAR_NOMINA = 'calcular-nomina';

/** Verificación en curso o fallida en esta sesión (null si no hay ninguna pendiente). */
export interface EstadoVerificacionServidor {
  nominaPeriodoId: string;
  fase: 'verificando' | 'error';
}

export interface CalculoServidorSombra {
  /** Pide al servidor recalcular la nómina y comparar. No espera ni lanza errores. */
  comparar(nominaPeriodoId: string): void;
  /**
   * Igual que `comparar`, pero espera la respuesta. Devuelve true si el servidor
   * registró la verificación. No lanza errores: el fallo queda en `estado`.
   */
  verificar(nominaPeriodoId: string): Promise<boolean>;
  /** false si la configuración no pide verificar en el servidor. */
  disponible(): boolean;
  /** CALC-SRV-03: la configuración pide que el servidor calcule y guarde. */
  calculaEnServidor(): boolean;
  /**
   * CALC-SRV-03: el servidor calcula y guarda la nómina. Lanza un Error con el motivo
   * para el usuario si no pudo.
   */
  calcular(nominaPeriodoId: string): Promise<CalculoGuardadoServidor>;
  /** Última verificación que registró el servidor en esta sesión (null si ninguna). */
  readonly ultimaVerificacion: Signal<VerificacionCalculoServidor | null>;
  readonly estado: Signal<EstadoVerificacionServidor | null>;
}

export interface CalculoGuardadoServidor {
  idCalculoPeriodo: number | null;
  idEmpresa: number | null;
}

/**
 * CALC-SRV-01/03. Solo se provee en el navegador (`app.config.ts`): la Edge
 * Function corre el mismo adaptador sin este token y así no se llama a sí misma.
 */
export const CALCULO_SERVIDOR_SOMBRA = new InjectionToken<CalculoServidorSombra>(
  'CalculoServidorSombra',
);

interface RespuestaCalcularNomina {
  comparacion?: ComparacionCalculoServidor;
  calculo?: {
    idCalculoPeriodo: number | null;
    idEmpresa: number;
    totalTrabajadores: number;
  };
  verificacion?: { id: number; verificadoAt: string; idCalculoPeriodo: number | null } | null;
  error?: string;
}

@Injectable()
export class CalculoServidorSombraService implements CalculoServidorSombra {
  private readonly supabase = injectSupabase();
  private readonly ultima = signal<VerificacionCalculoServidor | null>(null);
  readonly ultimaVerificacion = this.ultima.asReadonly();
  private readonly estadoActual = signal<EstadoVerificacionServidor | null>(null);
  readonly estado = this.estadoActual.asReadonly();

  comparar(nominaPeriodoId: string): void {
    void this.verificar(nominaPeriodoId);
  }

  async verificar(nominaPeriodoId: string): Promise<boolean> {
    if (!this.disponible()) return false;
    this.estadoActual.set({ nominaPeriodoId, fase: 'verificando' });
    const registrada = await this.ejecutar(nominaPeriodoId);
    this.estadoActual.set(registrada ? null : { nominaPeriodoId, fase: 'error' });
    return registrada;
  }

  disponible(): boolean {
    const modo = this.modo();
    return modo === 'comparar' || modo === 'servidor';
  }

  calculaEnServidor(): boolean {
    return this.modo() === 'servidor';
  }

  async calcular(nominaPeriodoId: string): Promise<CalculoGuardadoServidor> {
    this.estadoActual.set(null);
    const { data, error } = await this.supabase.functions.invoke<RespuestaCalcularNomina>(
      FUNCION_CALCULAR_NOMINA,
      { body: { nominaPeriodoId, modo: 'calcular' } },
    );
    const calculo = data?.calculo;
    if (error || !calculo) {
      throw new Error(
        (await motivoDeError(error)) ?? data?.error ?? 'El servidor no pudo calcular la nómina. Intente de nuevo.',
      );
    }
    if (data.verificacion) {
      this.ultima.set({
        nominaPeriodoId,
        idCalculoPeriodo: data.verificacion.idCalculoPeriodo,
        coincide: true,
        trabajadoresComparados: calculo.totalTrabajadores,
        trabajadoresConDiferencia: 0,
        verificadoAt: data.verificacion.verificadoAt,
        diferencias: [],
      });
    }
    return { idCalculoPeriodo: calculo.idCalculoPeriodo, idEmpresa: calculo.idEmpresa };
  }

  private modo() {
    try {
      return getAppConfig().calculoServidor ?? 'off';
    } catch {
      return 'off';
    }
  }

  private async ejecutar(nominaPeriodoId: string): Promise<boolean> {
    try {
      const { data, error } = await this.supabase.functions.invoke<RespuestaCalcularNomina>(
        FUNCION_CALCULAR_NOMINA,
        { body: { nominaPeriodoId, modo: 'comparar' } },
      );
      const comparacion = data?.comparacion;
      if (error || !comparacion) {
        console.warn('[calculo-servidor] No se pudo comparar el cálculo.', error ?? data?.error);
        return false;
      }
      if (!comparacion.coincide) {
        console.warn('[calculo-servidor] El servidor obtuvo un cálculo distinto.', {
          nominaPeriodoId,
          ...comparacion,
        });
      }
      // Solo se publica si quedó registrada: la pantalla muestra lo que está en la base.
      if (data.verificacion) {
        this.ultima.set({
          nominaPeriodoId,
          idCalculoPeriodo: data.verificacion.idCalculoPeriodo,
          coincide: comparacion.coincide,
          trabajadoresComparados: comparacion.trabajadoresComparados,
          trabajadoresConDiferencia: comparacion.trabajadoresConDiferencia,
          verificadoAt: data.verificacion.verificadoAt,
          diferencias: comparacion.diferencias,
        });
        return true;
      }
      return false;
    } catch (error) {
      console.warn('[calculo-servidor] No se pudo comparar el cálculo.', error);
      return false;
    }
  }
}

/**
 * El mensaje que devolvió la función (`{ error }`), si el error trae la respuesta.
 * supabase-js entrega la respuesta HTTP en `error.context`.
 */
async function motivoDeError(error: unknown): Promise<string | null> {
  const contexto = (error as { context?: unknown } | null)?.context;
  if (!contexto || typeof (contexto as Response).json !== 'function') return null;
  try {
    const cuerpo = (await (contexto as Response).clone().json()) as { error?: unknown };
    return typeof cuerpo?.error === 'string' && cuerpo.error.trim() ? cuerpo.error.trim() : null;
  } catch {
    return null;
  }
}

/** Provider para `app.config.ts`. */
export function provideCalculoServidorSombra() {
  return { provide: CALCULO_SERVIDOR_SOMBRA, useClass: CalculoServidorSombraService };
}
