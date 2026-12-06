import { Injectable, InjectionToken, signal, type Signal } from '@angular/core';

import { getAppConfig } from '../../../config/runtime-config';
import { injectSupabase } from '../../../core/services/supabase.service';
import type { VerificacionCalculoServidor } from '../models/calculo-servidor-verificacion.models';
import type { ComparacionCalculoServidor } from '../rules/calculo-servidor-comparacion.rules';

/** Nombre de la Edge Function que recalcula la nómina en el servidor. */
export const FUNCION_CALCULAR_NOMINA = 'calcular-nomina';

export interface CalculoServidorSombra {
  /** Pide al servidor recalcular la nómina y comparar. No espera ni lanza errores. */
  comparar(nominaPeriodoId: string): void;
  /** Última verificación que registró el servidor en esta sesión (null si ninguna). */
  readonly ultimaVerificacion: Signal<VerificacionCalculoServidor | null>;
}

/**
 * CALC-SRV-01 fase 1. Solo se provee en el navegador (`app.config.ts`): la Edge
 * Function corre el mismo adaptador sin este token y así no se llama a sí misma.
 */
export const CALCULO_SERVIDOR_SOMBRA = new InjectionToken<CalculoServidorSombra>(
  'CalculoServidorSombra',
);

interface RespuestaCalcularNomina {
  comparacion?: ComparacionCalculoServidor;
  verificacion?: { id: number; verificadoAt: string; idCalculoPeriodo: number | null } | null;
  error?: string;
}

@Injectable()
export class CalculoServidorSombraService implements CalculoServidorSombra {
  private readonly supabase = injectSupabase();
  private readonly ultima = signal<VerificacionCalculoServidor | null>(null);
  readonly ultimaVerificacion = this.ultima.asReadonly();

  comparar(nominaPeriodoId: string): void {
    if (!this.habilitado()) return;
    void this.ejecutar(nominaPeriodoId);
  }

  private habilitado(): boolean {
    try {
      return getAppConfig().calculoServidor === 'comparar';
    } catch {
      return false;
    }
  }

  private async ejecutar(nominaPeriodoId: string): Promise<void> {
    try {
      const { data, error } = await this.supabase.functions.invoke<RespuestaCalcularNomina>(
        FUNCION_CALCULAR_NOMINA,
        { body: { nominaPeriodoId, modo: 'comparar' } },
      );
      const comparacion = data?.comparacion;
      if (error || !comparacion) {
        console.warn('[calculo-servidor] No se pudo comparar el cálculo.', error ?? data?.error);
        return;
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
      }
    } catch (error) {
      console.warn('[calculo-servidor] No se pudo comparar el cálculo.', error);
    }
  }
}

/** Provider para `app.config.ts`. */
export function provideCalculoServidorSombra() {
  return { provide: CALCULO_SERVIDOR_SOMBRA, useClass: CalculoServidorSombraService };
}
