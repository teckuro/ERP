/**
 * CALC-SRV-01/03: corre el cálculo de nómina del ERP fuera del navegador.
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
import { ErpPermisosRemuneracionesService } from '../app/core/auth/erp-permisos-remuneraciones.service';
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
  | {
      ok: true;
      comparacion: ComparacionCalculoServidor;
      /** Empresa de la nómina (leída con la RLS del usuario). */
      idEmpresa: number;
      /** Snapshot comparado. */
      idCalculoPeriodo: number | null;
      /** Usuario validado por Auth. */
      usuarioId: string;
    }
  | { ok: false; status: number; error: string };

/**
 * Modo comparar: recalcula la nómina y la compara con el cálculo guardado. No
 * escribe nada: usa las fichas ya congeladas de la nómina (las del cálculo
 * guardado) en vez de volver a congelarlas.
 */
export async function compararCalculoNominaEnServidor(
  entrada: CalcularNominaServidorEntrada,
): Promise<CalcularNominaServidorSalida> {
  const cliente = createClient<Database>(entrada.supabaseUrl, entrada.supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  // setSession valida el token contra Auth. Sin refresh token: la función dura segundos.
  const { data: sesion, error: errorSesion } = await cliente.auth.setSession({
    access_token: entrada.accessToken,
    refresh_token: 'sin-refresh',
  });
  const usuarioId = sesion?.user?.id;
  if (errorSesion || !usuarioId) {
    return { ok: false, status: 401, error: 'Sesión no válida.' };
  }

  const injector = crearInjectorServidor(cliente);
  try {
    const { auth, permisos, adaptador } = runInInjectionContext(injector, () => ({
      auth: inject(AuthService),
      permisos: inject(ErpPermisosRemuneracionesService),
      adaptador: inject(NominaPeriodoCalculoAdapterService),
    }));
    // AuthService lee la sesión del cliente; la empresa activa sale de su JWT.
    await auth.getSession();
    // Sin el perfil confirmado los servicios no conceden permisos (SEC-11).
    await permisos.asegurarPermisosPerfil();

    const [resumen, guardado] = await Promise.all([
      adaptador.obtenerResumenCalculo(entrada.nominaPeriodoId),
      adaptador.obtenerResultadoPersistido(entrada.nominaPeriodoId),
    ]);
    if (!guardado) {
      return { ok: false, status: 409, error: 'La nómina no tiene un cálculo guardado para comparar.' };
    }
    const { nomina, resultado } = await adaptador.calcularResultado(entrada.nominaPeriodoId, {
      insumosFicha: 'leer-congelados',
    });
    const idEmpresa = Number(nomina.empresaId);
    if (!Number.isInteger(idEmpresa) || idEmpresa <= 0) {
      return { ok: false, status: 422, error: 'La nómina no tiene empresa.' };
    }
    return {
      ok: true,
      comparacion: compararCalculoServidor(guardado, resultado),
      idEmpresa,
      idCalculoPeriodo: resumen?.idCalculoPeriodo ?? null,
      usuarioId,
    };
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : String(error);
    return { ok: false, status: 422, error: mensaje };
  } finally {
    injector.destroy();
  }
}

/** Entrada del modo calcular: además del usuario, la clave service_role para guardar. */
export interface GuardarCalculoServidorEntrada extends CalcularNominaServidorEntrada {
  serviceRoleKey: string;
}

export type GuardarCalculoServidorSalida =
  | {
      ok: true;
      idEmpresa: number;
      idCalculoPeriodo: number | null;
      usuarioId: string;
      totalTrabajadores: number;
      totalHaberes: number;
      totalDescuentos: number;
      totalLiquido: number;
    }
  | { ok: false; status: number; error: string };

/**
 * RPC que solo puede hacer el servidor (CALC-SRV-03). El adaptador las llama con su
 * nombre de siempre; el cliente del servidor las desvía a `<nombre>_servidor` con
 * service_role y la identidad del usuario. La base rechaza el cálculo por otro camino.
 */
export const RPC_SOLO_SERVIDOR: ReadonlySet<string> = new Set([
  'guardar_nomina_calculo_snapshot',
  'transicionar_nomina_periodo',
]);

/** Payload del JWT (ya verificado por el gateway y por Auth en setSession). */
export function claimsDelJwt(token: string): Record<string, unknown> | null {
  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const relleno = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const payload: unknown = JSON.parse(atob(relleno));
    return payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * Cliente que se comporta como el del usuario salvo en `RPC_SOLO_SERVIDOR`, que van
 * por el cliente service_role a `<nombre>_servidor` con `p_claims`.
 */
export function clienteConRpcDeServidor(
  usuario: SupabaseClient<Database>,
  servicio: SupabaseClient<Database>,
  claims: Record<string, unknown>,
): SupabaseClient<Database> {
  const rpc = (nombre: string, args?: Record<string, unknown>, opciones?: unknown) => {
    if (!RPC_SOLO_SERVIDOR.has(nombre)) {
      return (usuario.rpc as (...a: unknown[]) => unknown)(nombre, args, opciones);
    }
    return (servicio.rpc as (...a: unknown[]) => unknown)(
      `${nombre}_servidor`,
      { p_claims: claims, ...(args ?? {}) },
      opciones,
    );
  };
  return new Proxy(usuario, {
    get(objetivo, propiedad) {
      if (propiedad === 'rpc') return rpc;
      const valor = Reflect.get(objetivo, propiedad, objetivo);
      return typeof valor === 'function' ? valor.bind(objetivo) : valor;
    },
  });
}

/**
 * Modo calcular (CALC-SRV-03): calcula y guarda la nómina como lo hacía el navegador,
 * con el mismo adaptador. Lee y escribe como el usuario; solo el guardado del cálculo y
 * la transición a «calculada» pasan por las RPC de servidor.
 */
export async function calcularYGuardarNominaEnServidor(
  entrada: GuardarCalculoServidorEntrada,
): Promise<GuardarCalculoServidorSalida> {
  const opcionesCliente = {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  };
  const usuario = createClient<Database>(entrada.supabaseUrl, entrada.supabaseAnonKey, opcionesCliente);
  const { data: sesion, error: errorSesion } = await usuario.auth.setSession({
    access_token: entrada.accessToken,
    refresh_token: 'sin-refresh',
  });
  const usuarioId = sesion?.user?.id;
  const claims = claimsDelJwt(entrada.accessToken);
  if (errorSesion || !usuarioId || !claims || claims['sub'] !== usuarioId) {
    return { ok: false, status: 401, error: 'Sesión no válida.' };
  }

  const servicio = createClient<Database>(entrada.supabaseUrl, entrada.serviceRoleKey, opcionesCliente);
  const injector = crearInjectorServidor(clienteConRpcDeServidor(usuario, servicio, claims));
  try {
    const { auth, permisos, adaptador } = runInInjectionContext(injector, () => ({
      auth: inject(AuthService),
      permisos: inject(ErpPermisosRemuneracionesService),
      adaptador: inject(NominaPeriodoCalculoAdapterService),
    }));
    await auth.getSession();
    // Sin el perfil confirmado los servicios no conceden permisos (SEC-11).
    await permisos.asegurarPermisosPerfil();

    const { resultado, idCalculoPeriodo, idEmpresa } = await adaptador.calcular(entrada.nominaPeriodoId);
    if (idEmpresa == null) {
      return { ok: false, status: 422, error: 'La nómina no tiene empresa.' };
    }
    return {
      ok: true,
      idEmpresa,
      idCalculoPeriodo: idCalculoPeriodo ?? null,
      usuarioId,
      totalTrabajadores: resultado.resumen.totalTrabajadoresCalculados,
      totalHaberes: resultado.resumen.totalHaberes,
      totalDescuentos: resultado.resumen.totalDescuentos,
      totalLiquido: resultado.resumen.totalLiquidoPreliminar,
    };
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
