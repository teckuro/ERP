/**
 * CALC-SRV-01: cálculo de nómina en el servidor.
 *
 * Corre el mismo código de cálculo que la app (src/servidor/calcular-nomina.servidor.ts),
 * empaquetado en `motor.bundle.mjs` por `npm run fn:calcular-nomina:build`. Lee la
 * base como el usuario que llama (su JWT y su RLS), así que solo ve su empresa.
 *
 * Modo `calcular` (CALC-SRV-03, POST JSON `{ nominaPeriodoId, modo: 'calcular' }`):
 * calcula y guarda la nómina. El guardado del cálculo y la transición a «calculada» van
 * por las RPC `*_servidor` (solo service_role), que corren como el usuario; la base
 * rechaza cálculos guardados por otro camino en las empresas con `calculo_solo_servidor`.
 * Registra la verificación (coincide: la hizo el servidor) para el control de aprobación.
 *
 * Modo `comparar` (CALC-SRV-01): recalcula la nómina y la compara con el cálculo
 * guardado. No lo toca: registra la comparación en `nomina_calculo_verificacion`.
 *
 * La verificación se escribe con service_role, para que nadie pueda marcar su propio
 * cálculo como verificado.
 *
 * Despliegue: `npm run fn:calcular-nomina:deploy` (genera el bundle y despliega).
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

import { corsPreflightResponse, resolveCors } from '../_shared/cors.ts';
import { checkRateLimit, clientKeyFromRequest } from '../_shared/rate-limit.ts';
// @ts-ignore: módulo generado por scripts/build-fn-calcular-nomina.mjs (no versionado).
import { calcularYGuardarNominaEnServidor, compararCalculoNominaEnServidor } from './motor.bundle.mjs';

/** Un cálculo recorre toda la dotación: tope bajo por usuario. */
const RATE_LIMIT = 10;
const RATE_WINDOW_MS = 60_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type CorsHeaders = Record<string, string>;

function jsonResponse(corsHeaders: CorsHeaders, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function sujetoDelJwt(token: string): string | null {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload?.sub === 'string' ? payload.sub : null;
  } catch {
    return null;
  }
}

console.info('calcular-nomina: worker started');

Deno.serve(async (req) => {
  const { allowed, headers: corsHeaders } = resolveCors(req);

  if (req.method === 'OPTIONS') {
    return corsPreflightResponse(req);
  }
  if (!allowed && req.headers.get('Origin')) {
    return jsonResponse(corsHeaders, { error: 'Origen no permitido' }, 403);
  }
  if (req.method !== 'POST') {
    return jsonResponse(corsHeaders, { error: 'Método no permitido' }, 405);
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return jsonResponse(corsHeaders, { error: 'No autorizado' }, 401);
  }
  const accessToken = authHeader.slice('Bearer '.length).trim();

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
    return jsonResponse(corsHeaders, { error: 'Función no configurada en el servidor' }, 503);
  }

  // El JWT ya lo verificó el gateway (verify_jwt) y lo vuelve a validar setSession.
  const rate = checkRateLimit({
    key: `calcular-nomina:${clientKeyFromRequest(req, sujetoDelJwt(accessToken))}`,
    limit: RATE_LIMIT,
    windowMs: RATE_WINDOW_MS,
  });
  if (!rate.ok) {
    return new Response(
      JSON.stringify({ error: 'Demasiados cálculos seguidos. Espere un momento e intente nuevamente.' }),
      {
        status: 429,
        headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Retry-After': String(rate.retryAfterSec) },
      },
    );
  }

  let body: { nominaPeriodoId?: unknown; modo?: unknown };
  try {
    body = await req.json();
  } catch {
    return jsonResponse(corsHeaders, { error: 'Cuerpo JSON inválido' }, 400);
  }
  const nominaPeriodoId = typeof body.nominaPeriodoId === 'string' ? body.nominaPeriodoId.trim() : '';
  if (!UUID.test(nominaPeriodoId)) {
    return jsonResponse(corsHeaders, { error: 'nominaPeriodoId inválido' }, 400);
  }
  if (body.modo !== 'comparar' && body.modo !== 'calcular') {
    return jsonResponse(corsHeaders, { error: "Modo no soportado. Use 'calcular' o 'comparar'." }, 400);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });

  if (body.modo === 'calcular') {
    return calcular({ corsHeaders, admin, supabaseUrl, supabaseAnonKey, serviceRoleKey, accessToken, nominaPeriodoId });
  }

  const inicio = Date.now();
  const salida = await compararCalculoNominaEnServidor({
    supabaseUrl,
    supabaseAnonKey,
    accessToken,
    nominaPeriodoId,
  });
  const ms = Date.now() - inicio;

  if (!salida.ok) {
    console.warn('calcular-nomina: sin comparación', { nominaPeriodoId, status: salida.status, error: salida.error, ms });
    return jsonResponse(corsHeaders, { error: salida.error }, salida.status);
  }

  const { comparacion } = salida;
  if (comparacion.coincide) {
    console.info('calcular-nomina: coincide', { nominaPeriodoId, trabajadores: comparacion.trabajadoresComparados, ms });
  } else {
    // Sin RUT ni nombres: solo ids y montos.
    console.warn('calcular-nomina: DIFERENCIA', JSON.stringify({ nominaPeriodoId, ms, ...comparacion }));
  }

  const { data: verificacion, error: errorRegistro } = await admin
    .from('nomina_calculo_verificacion')
    .insert({
      id_empresa: salida.idEmpresa,
      id_nomina_periodo: nominaPeriodoId,
      id_calculo_periodo: salida.idCalculoPeriodo,
      coincide: comparacion.coincide,
      trabajadores_comparados: comparacion.trabajadoresComparados,
      trabajadores_con_diferencia: comparacion.trabajadoresConDiferencia,
      diferencias: comparacion.diferencias,
      totales: comparacion.totales,
      duracion_ms: ms,
      verificado_por: salida.usuarioId,
    })
    .select('id, verificado_at')
    .single();
  if (errorRegistro) {
    console.error('calcular-nomina: no se pudo registrar la verificación', errorRegistro.message);
  }

  return jsonResponse(corsHeaders, {
    comparacion,
    verificacion: verificacion
      ? {
          id: verificacion.id,
          verificadoAt: verificacion.verificado_at,
          idCalculoPeriodo: salida.idCalculoPeriodo,
        }
      : null,
  });
});

interface EntradaCalcular {
  corsHeaders: CorsHeaders;
  // deno-lint-ignore no-explicit-any
  admin: any;
  supabaseUrl: string;
  supabaseAnonKey: string;
  serviceRoleKey: string;
  accessToken: string;
  nominaPeriodoId: string;
}

async function calcular(entrada: EntradaCalcular): Promise<Response> {
  const { corsHeaders, admin, nominaPeriodoId } = entrada;
  const inicio = Date.now();
  const salida = await calcularYGuardarNominaEnServidor({
    supabaseUrl: entrada.supabaseUrl,
    supabaseAnonKey: entrada.supabaseAnonKey,
    serviceRoleKey: entrada.serviceRoleKey,
    accessToken: entrada.accessToken,
    nominaPeriodoId,
  });
  const ms = Date.now() - inicio;

  if (!salida.ok) {
    console.warn('calcular-nomina: sin cálculo', { nominaPeriodoId, status: salida.status, error: salida.error, ms });
    return jsonResponse(corsHeaders, { error: salida.error }, salida.status);
  }
  console.info('calcular-nomina: calculada', { nominaPeriodoId, trabajadores: salida.totalTrabajadores, ms });

  const { data: verificacion, error: errorRegistro } = await admin
    .from('nomina_calculo_verificacion')
    .insert({
      id_empresa: salida.idEmpresa,
      id_nomina_periodo: nominaPeriodoId,
      id_calculo_periodo: salida.idCalculoPeriodo,
      coincide: true,
      trabajadores_comparados: salida.totalTrabajadores,
      trabajadores_con_diferencia: 0,
      diferencias: [],
      totales: {
        origen: 'servidor',
        totalHaberes: salida.totalHaberes,
        totalDescuentos: salida.totalDescuentos,
        totalLiquido: salida.totalLiquido,
      },
      duracion_ms: ms,
      verificado_por: salida.usuarioId,
    })
    .select('id, verificado_at')
    .single();
  if (errorRegistro) {
    console.error('calcular-nomina: no se pudo registrar la verificación', errorRegistro.message);
  }

  return jsonResponse(corsHeaders, {
    calculo: {
      idCalculoPeriodo: salida.idCalculoPeriodo,
      idEmpresa: salida.idEmpresa,
      totalTrabajadores: salida.totalTrabajadores,
    },
    verificacion: verificacion
      ? { id: verificacion.id, verificadoAt: verificacion.verificado_at, idCalculoPeriodo: salida.idCalculoPeriodo }
      : null,
  });
}
