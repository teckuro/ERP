/**
 * Smoke CALC-SRV — Edge Function calcular-nomina con una sesión real de staging.
 *
 *   npm run smoke:calculo                compara cada nómina calculada con su cálculo guardado
 *   npm run smoke:calculo -- --calcular  además calcula y guarda la primera nómina aún no liquidada
 *
 * Corre solo contra staging. Usa las mismas variables que smoke:sec.
 */
import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { cargarEntornoStaging } from './lib/entorno-staging.mjs';

cargarEntornoStaging();

const ok = (msg) => console.log(`[smoke calculo] OK: ${msg}`);
function fail(msg) {
  console.error(`[smoke calculo] FAIL: ${msg}`);
  process.exit(1);
}

const config = JSON.parse(
  fs.readFileSync(new URL('../public/app-config.json', import.meta.url), 'utf8').replace(/^﻿/, ''),
);
const email = process.env['E2E_SUPABASE_AUTH_EMAIL'];
const password = process.env['E2E_SUPABASE_AUTH_PASSWORD'];
if (!email || !password) fail('Faltan las credenciales E2E de staging');

const cliente = createClient(config.supabaseUrl, config.supabaseAnonKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const { error: errorLogin } = await cliente.auth.signInWithPassword({ email, password });
if (errorLogin) fail(`Login → ${errorLogin.message}`);

async function invocar(nominaPeriodoId, modo) {
  const { data, error } = await cliente.functions.invoke('calcular-nomina', {
    body: { nominaPeriodoId, modo },
  });
  if (!error) return { status: 200, data };
  return { status: error.context?.status ?? 0, data: await error.context?.json?.().catch(() => null) };
}

const { data: nominas, error } = await cliente.from('nomina_periodo').select('id, periodo, estado').order('periodo');
if (error) fail(`nomina_periodo → ${error.message}`);

// Se comparan todas antes de fallar: una diferencia no debe ocultar las demás.
let comparadas = 0;
const conDiferencia = [];
for (const nomina of nominas) {
  const r = await invocar(nomina.id, 'comparar');
  if (r.status === 409) continue; // Sin cálculo guardado.
  if (r.status !== 200) fail(`comparar ${nomina.periodo} (${nomina.estado}) respondió ${r.status}: ${r.data?.error}`);
  const comparacion = r.data?.comparacion ?? r.data;
  comparadas += 1;
  if (comparacion?.coincide !== true) {
    const { guardado, servidor } = comparacion?.totales ?? {};
    conDiferencia.push(
      `${nomina.periodo} (${nomina.estado}): líquido guardado ${guardado?.liquido}, servidor ${servidor?.liquido}`,
    );
  }
}
if (conDiferencia.length > 0) {
  fail(
    `${conDiferencia.length} de ${comparadas} nómina(s) dan otro resultado. Si un parámetro se corrigió ` +
      `después del cálculo, hay que recalcularlas:\n  ${conDiferencia.join('\n  ')}`,
  );
}
if (comparadas === 0) fail('No hay nóminas calculadas para comparar');
ok(`${comparadas} nómina(s) recalculadas en el servidor coinciden con lo guardado`);

if (process.argv.includes('--calcular')) {
  const nomina = nominas.find((n) => ['calculada', 'dotacion_generada'].includes(n.estado));
  if (!nomina) {
    console.warn('[smoke calculo] WARN: no hay nóminas por recalcular; se omite el recálculo');
  } else {
    const r = await invocar(nomina.id, 'calcular');
    if (r.status === 200) ok('una nómina se calculó y guardó desde el servidor');
    else if (r.status === 422) {
      console.warn(`[smoke calculo] WARN: los datos de la nómina impiden calcularla: ${r.data?.error}`);
    } else fail(`calcular respondió ${r.status}: ${r.data?.error}`);
  }
}
