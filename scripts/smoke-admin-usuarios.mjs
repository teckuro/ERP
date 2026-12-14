/**
 * Smoke ADMIN-01 / SEC-11 — Edge Function admin-usuarios con sesiones reales de staging.
 *
 * No deja cambios: solo lista, e intenta operaciones que deben rechazarse. Antes de probar
 * la del último administrador comprueba que no haya otro con acceso.
 *
 * Corre solo contra staging. Usa las mismas variables que smoke:sec.
 */
import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { cargarEntornoStaging } from './lib/entorno-staging.mjs';

cargarEntornoStaging();

const ok = (msg) => console.log(`[smoke admin] OK: ${msg}`);
function fail(msg) {
  console.error(`[smoke admin] FAIL: ${msg}`);
  process.exit(1);
}

const config = JSON.parse(
  fs.readFileSync(new URL('../public/app-config.json', import.meta.url), 'utf8').replace(/^﻿/, ''),
);

async function sesion(sufijo) {
  const email = process.env[`E2E_SUPABASE_AUTH_EMAIL${sufijo}`];
  const password = process.env[`E2E_SUPABASE_AUTH_PASSWORD${sufijo}`];
  if (!email || !password) fail(`Faltan las credenciales E2E${sufijo} de staging`);
  const cliente = createClient(config.supabaseUrl, config.supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await cliente.auth.signInWithPassword({ email, password });
  if (error) fail(`Login → ${error.message}`);
  return { cliente, id: data.user.id };
}

async function invocar(cliente, body) {
  const { data, error } = await cliente.functions.invoke('admin-usuarios', { body });
  if (!error) return { status: 200, data };
  return { status: error.context?.status ?? 0, data: await error.context?.json?.().catch(() => null) };
}

async function esperar(label, cliente, body, status) {
  const r = await invocar(cliente, body);
  if (r.status !== status) fail(`${label}: se esperaba ${status} y respondió ${r.status}`);
  ok(`${label} (${status})`);
  return r.data;
}

const admin = await sesion('');
const consulta = await sesion('_CONSULTA');

await esperar('Consulta no administra usuarios', consulta.cliente, { accion: 'listar' }, 403);
const { usuarios } = await esperar('Admin lista usuarios', admin.cliente, { accion: 'listar' }, 200);

const { data: perfiles, error } = await admin.cliente.rpc('listar_perfiles_acceso');
if (error) fail(`listar_perfiles_acceso → ${error.message}`);
const nivel = (u) => perfiles.find((p) => p.id_perfil === u.idPerfil)?.rol_base ?? u.rol;
const otros = usuarios.filter(
  (u) => u.id !== admin.id && !u.desactivado && nivel(u) === 'admin_sistema',
);
const destino = perfiles.find((p) => p.rol_base === 'consulta_remuneraciones');

if (otros.length === 0 && destino) {
  await esperar(
    'El último administrador no puede bajarse de nivel',
    admin.cliente,
    { accion: 'asignar_perfil', userId: admin.id, idPerfil: destino.id_perfil },
    409,
  );
} else {
  console.warn('[smoke admin] WARN: hay otro administrador; se omite la prueba del último');
}
await esperar(
  'Nadie desactiva su propia cuenta',
  admin.cliente,
  { accion: 'desactivar', userId: admin.id },
  400,
);
