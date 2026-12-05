import { Injectable, InjectionToken } from '@angular/core';

import { getAppConfig } from '../../../config/runtime-config';
import { injectSupabase } from '../../../core/services/supabase.service';
import type { ComparacionCalculoServidor } from '../rules/calculo-servidor-comparacion.rules';

/** Nombre de la Edge Function que recalcula la nómina en el servidor. */
export const FUNCION_CALCULAR_NOMINA = 'calcular-nomina';

export interface CalculoServidorSombra {
  /** Pide al servidor recalcular la nómina y comparar. No espera ni lanza errores. */
  comparar(nominaPeriodoId: string): void;
}

/**
 * CALC-SRV-01 fase 1. Solo se provee en el navegador (`app.config.ts`): la Edge
 * Function corre el mismo adaptador sin este token y así no se llama a sí misma.
 */
export const CALCULO_SERVIDOR_SOMBRA = new InjectionToken<CalculoServidorSombra>(
  'CalculoServidorSombra',
);

@Injectable()
export class CalculoServidorSombraService implements CalculoServidorSombra {
  private readonly supabase = injectSupabase();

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
      const { data, error } = await this.supabase.functions.invoke<{
        comparacion?: ComparacionCalculoServidor;
        error?: string;
      }>(FUNCION_CALCULAR_NOMINA, { body: { nominaPeriodoId, modo: 'comparar' } });
      if (error || !data?.comparacion) {
        console.warn('[calculo-servidor] No se pudo comparar el cálculo.', error ?? data?.error);
        return;
      }
      if (data.comparacion.coincide) {
        console.info('[calculo-servidor] El servidor obtuvo el mismo cálculo.', {
          nominaPeriodoId,
          trabajadores: data.comparacion.trabajadoresComparados,
        });
      } else {
        console.warn('[calculo-servidor] El servidor obtuvo un cálculo distinto.', {
          nominaPeriodoId,
          ...data.comparacion,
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

