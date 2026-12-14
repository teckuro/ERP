/**
 * Smoke ASIS-01 — asistente en staging: orígenes permitidos, sesión y límite de uso.
 *
 * Corre solo contra staging, con el usuario consulta de los E2E. Gasta su cuota de un minuto: si
 * NVIDIA_API_KEY está configurada, hasta 10 consultas cortas llegan al proveedor.
 */
import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { cargarEntornoStaging } from './lib/entorno-staging.mjs';

cargarEntornoStaging();

const LIMITE = 10;

function fail(msg) {
  console.error(`[smoke asistente] FAIL: ${msg}`);
  process.exit(1);
}
function exigir(condicion, msg) {
  if (!condicion) fail(msg);
  console.log(`[smoke asistente] OK: ${msg}`);
}

const crudo = fs.readFileSync(new URL('../public/app-config.json', import.meta.url), 'utf8');
const { supabaseUrl, supabaseAnonKey, asistentePreguntorFunction } = JSON.parse(
  crudo.replace(/^﻿/, ''),
);
const url = `${supabaseUrl}/functions/v1/${asistentePreguntorFunction ?? 'super-service'}`;

const preflight = (origen) =>
  fetch(url, {
    method: 'OPTIONS',
    headers: { Origin: origen, 'Access-Control-Request-Method': 'POST' },
  });

const local = await preflight('http://localhost:4200');
exigir(
  local.status === 204 &&
    local.headers.get('access-control-allow-origin') === 'http://localhost:4200',
  'localhost permitido en staging',
);
const ajeno = await preflight('https://sitio-ajeno.example');
exigir(
  ajeno.status === 403 && !ajeno.headers.get('access-control-allow-origin'),
  'origen ajeno rechazado (403)',
);

const client = createClient(supabaseUrl, supabaseAnonKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const { data, error } = await client.auth.signInWithPassword({
  email: process.env['E2E_SUPABASE_AUTH_EMAIL_CONSULTA'] ?? '',
  password: process.env['E2E_SUPABASE_AUTH_PASSWORD_CONSULTA'] ?? '',
});
if (error) fail(`Login consulta → ${error.message}`);

const preguntar = (token, pregunta = 'Responda solo: ok') =>
  fetch(url, {
    method: 'POST',
    headers: {
      apikey: supabaseAnonKey,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Origin: 'http://localhost:4200',
    },
    body: JSON.stringify({ pregunta }),
  });

const token = data.session.access_token;
exigir((await preguntar(supabaseAnonKey)).status === 401, 'sin sesión de usuario: 401');
exigir((await preguntar(token, '  ')).status === 400, 'pregunta vacía: 400, sin gastar cuota');

const respuestas = await Promise.all(Array.from({ length: LIMITE + 2 }, () => preguntar(token)));
const estados = respuestas.map((r) => r.status);
if (estados.includes(403)) fail('el perfil consulta no tiene el permiso «asistente»');
const limitadas = respuestas.filter((r) => r.status === 429);
exigir(
  limitadas.length === 2,
  `${LIMITE + 2} consultas simultáneas: ${LIMITE} admitidas y 2 rechazadas con 429`,
);
exigir(Number(limitadas[0].headers.get('retry-after')) > 0, '429 indica cuándo reintentar');

const admitidas = [...new Set(estados.filter((s) => s !== 429))];
if (admitidas.join() === '200') console.log('[smoke asistente] OK: el asistente respondió');
else console.warn(`[smoke asistente] WARN: admitidas con estado ${admitidas} (¿NVIDIA_API_KEY?)`);
