/**
 * CALC-SRV-01: corre el cálculo de nómina del ERP fuera del navegador.
 *
 * `scripts/build-fn-calcular-nomina.mjs` empaqueta este archivo con Angular y
 * supabase-js en un solo módulo para la Edge Function `calcular-nomina`. Usa los
 * mismos servicios que la app (no hay un segundo motor que mantener) con un
 * cliente Supabase autenticado como el usuario que llama: lee con su RLS.
 *
 * Este archivo no forma parte del build de la app (nadie lo importa desde main.ts).
 */
import '@angular/compiler';

import {
  EnvironmentInjector,
  Injector,
  createEnvironmentInjector,
  inject,
  provideZonelessChangeDetection,
  runInInjectionContext,
  ɵINJECTOR_SCOPE,
} from '@angular/core';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { AuthService } from '../app/core/auth/auth.service';
import type { Database } from '../app/core/models/database.types';
import { SUPABASE_CLIENT } from '../app/core/services/supabase.service';
import {
  compararCalculoServidor,
  type ComparacionCalculoServidor,
} from '../app/features/nomina-mensual/rules/calculo-servidor-comparacion.rules';
import { NominaPeriodoCalculoAdapterService } from '../app/features/nomina-mensual/services/nomina-periodo-calculo-adapter.service';

export interface CalcularNominaServidorEntrada {
  supabaseUrl: string;
  supabaseAnonKey: string;
  /** JWT del usuario que llama (header Authorization sin «Bearer »). */
  accessToken: string;
  nominaPeriodoId: string;
}

export type CalcularNominaServidorSalida =
  | { ok: true; comparacion: ComparacionCalculoServidor }
  | { ok: false; status: number; error: string };

/**
 * Modo comparar: recalcula la nómina y la compara con el cálculo guardado. No
 * guarda el resultado. Nota: el armado de la entrada vuelve a congelar los
 * insumos de la dotación (`congelar_insumos_nomina`), igual que al calcular en
 * pantalla; con los mismos datos el contenido queda igual.
 */
export async function compararCalculoNominaEnServidor(
  entrada: CalcularNominaServidorEntrada,
): Promise<CalcularNominaServidorSalida> {
  const cliente = createClient<Database>(entrada.supabaseUrl, entrada.supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  // setSession valida el token contra Auth. Sin refresh token: la función dura segundos.
  const { error: errorSesion } = await cliente.auth.setSession({
    access_token: entrada.accessToken,
    refresh_token: 'sin-refresh',
  });
  if (errorSesion) {
    return { ok: false, status: 401, error: 'Sesión no válida.' };
  }

  const injector = crearInjectorServidor(cliente);
  try {
    const { auth, adaptador } = runInInjectionContext(injector, () => ({
      auth: inject(AuthService),
      adaptador: inject(NominaPeriodoCalculoAdapterService),
    }));
    // AuthService lee la sesión del cliente; la empresa activa sale de su JWT.
    await auth.getSession();

    const guardado = await adaptador.obtenerResultadoPersistido(entrada.nominaPeriodoId);
    if (!guardado) {
      return { ok: false, status: 409, error: 'La nómina no tiene un cálculo guardado para comparar.' };
    }
    const { resultado } = await adaptador.calcularResultado(entrada.nominaPeriodoId);
    return { ok: true, comparacion: compararCalculoServidor(guardado, resultado) };
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : String(error);
    return { ok: false, status: 422, error: mensaje };
  } finally {
    injector.destroy();
  }
}

function crearInjectorServidor(cliente: SupabaseClient<Database>): EnvironmentInjector {
  const raiz = Injector.create({ providers: [] }) as unknown as EnvironmentInjector;
  return createEnvironmentInjector(
    [
      { provide: SUPABASE_CLIENT, useValue: cliente },
      // Los servicios usan providedIn: 'root'; este injector hace de raíz.
      { provide: ɵINJECTOR_SCOPE, useValue: 'root' },
      // limpiarAlCambiarUsuario usa effect(): necesita un planificador aunque nunca corra.
      provideZonelessChangeDetection(),
    ],
    raiz,
  );
}
