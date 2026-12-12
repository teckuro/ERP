/**
 * Provisiona (o reutiliza) el usuario E2E de solo consulta para el smoke SEC-04. SOLO STAGING.
 *
 *   npm run config:staging && npm run fixture:sec:consulta
 *
 * Variables, todas en .env.staging (este script no lee .env, que es producción):
 *   E2E_SUPABASE_AUTH_EMAIL / E2E_SUPABASE_AUTH_PASSWORD     admin de staging (crea el usuario)
 *   E2E_SUPABASE_AUTH_EMAIL_CONSULTA                         por defecto consulta@erp-staging.test
 *   E2E_SUPABASE_AUTH_PASSWORD_CONSULTA                      obligatoria: no hay contraseña por defecto
 *
 * Se niega a correr si public/app-config.json no apunta a STAGING_SUPABASE_URL. Antes leía .env y
 * traía una contraseña fija en el código: así se creó un usuario de consulta en producción con
 * una clave publicada en el repo. Tampoco escribe .env.local.e2e: ese archivo tapaba .env.staging.
 */
import { createClient } from '@supabase/supabase-js';
import { config as loadEnv } from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
loadEnv({ path: path.resolve(__dirname, '..', '.env.staging'), quiet: true });

const CONSULTA_EMAIL = (
  process.env['E2E_SUPABASE_AUTH_EMAIL_CONSULTA'] ?? 'consulta@erp-staging.test'
).trim();
const CONSULTA_PASSWORD = process.env['E2E_SUPABASE_AUTH_PASSWORD_CONSULTA'] ?? '';

function fail(msg) {
  console.error(`[sec consulta fixture] FAIL: ${msg}`);
  process.exit(1);
}

function ok(msg) {
  console.log(`[sec consulta fixture] OK: ${msg}`);
}

function loadAppConfig() {
  const configPath = path.join(__dirname, '..', 'public', 'app-config.json');
  const raw = fs.readFileSync(configPath, 'utf8');
  const parsed = JSON.parse(raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw);
  return {
    supabaseUrl: (parsed.supabaseUrl ?? '').replace(/\/$/, ''),
    supabaseAnonKey: parsed.supabaseAnonKey ?? '',
  };
}

/** Falla cerrado: sin la URL de staging, o si app-config.json apunta a otra base, no corre. */
function exigirStaging(supabaseUrl) {
  const staging = (process.env['STAGING_SUPABASE_URL'] ?? '').trim().replace(/\/$/, '');
  if (!staging) fail('Falta STAGING_SUPABASE_URL en .env.staging.');
  if (supabaseUrl !== staging) {
    fail('public/app-config.json no apunta a staging. Corra npm run config:staging antes.');
  }
}

async function obtenerIdPerfilConsulta(client) {
  const { data, error } = await client
    .from('perfil_acceso')
    .select('id_perfil, nombre, rol_base')
    .eq('rol_base', 'consulta_remuneraciones')
    .limit(1)
    .maybeSingle();
  if (error) fail(`perfil_acceso → ${error.message}`);
  if (!data?.id_perfil) fail('No existe perfil Consulta en perfil_acceso');
  return data.id_perfil;
}

async function listarUsuariosEdge(client) {
  const { data, error } = await client.functions.invoke('admin-usuarios', {
    body: { accion: 'listar' },
  });
  if (error?.context?.status === 404) {
    fail('La Edge Function admin-usuarios no está desplegada en este proyecto: no se puede crear el usuario.');
  }
  if (error) fail(`admin-usuarios listar → ${error.message}`);
  return data?.usuarios ?? data ?? [];
}

async function crearUsuarioEdge(client, idPerfil) {
  const { data, error } = await client.functions.invoke('admin-usuarios', {
    body: {
      accion: 'crear',
      email: CONSULTA_EMAIL,
      password: CONSULTA_PASSWORD,
      nombre: 'Consulta Smoke SEC',
      idPerfil,
    },
  });
  if (error && !String(error.message).includes('non-2xx')) {
    fail(`admin-usuarios crear → ${error.message}`);
  }
  if (data?.error && !/ya existe|exists/i.test(String(data.error))) {
    fail(String(data.error));
  }
  if (!data?.error) ok(`Usuario creado ${CONSULTA_EMAIL}`);
}

/** Intenta entrar como consulta. Devuelve el rol, o null si las credenciales no sirven. */
async function loginConsulta(supabaseUrl, supabaseAnonKey) {
  const probe = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await probe.auth.signInWithPassword({
    email: CONSULTA_EMAIL,
    password: CONSULTA_PASSWORD,
  });
  if (error) return null;
  const role = String(data.user?.app_metadata?.role ?? '');
  await probe.auth.signOut();
  return role;
}

function exigirRolConsulta(role) {
  if (!/consulta/i.test(role)) {
    fail(`${CONSULTA_EMAIL} entra, pero su rol es "${role || 'ninguno'}". Asígnele el perfil Consulta.`);
  }
  ok(`Login consulta verificado (rol ${role})`);
}

async function main() {
  if (!CONSULTA_PASSWORD) {
    fail('Defina E2E_SUPABASE_AUTH_PASSWORD_CONSULTA en .env.staging (no hay contraseña por defecto)');
  }

  const { supabaseUrl, supabaseAnonKey } = loadAppConfig();
  exigirStaging(supabaseUrl);

  // Si el usuario ya existe y entra, no hace falta crearlo (ni la Edge Function admin-usuarios).
  const rolExistente = await loginConsulta(supabaseUrl, supabaseAnonKey);
  if (rolExistente !== null) {
    exigirRolConsulta(rolExistente);
    return;
  }
  ok(`${CONSULTA_EMAIL} no entra con esa contraseña: se intenta crear con el admin`);

  const adminEmail = process.env['E2E_SUPABASE_AUTH_EMAIL'] ?? '';
  const adminPassword = process.env['E2E_SUPABASE_AUTH_PASSWORD'] ?? '';
  if (!adminEmail || !adminPassword) {
    fail('Defina E2E_SUPABASE_AUTH_EMAIL y E2E_SUPABASE_AUTH_PASSWORD (admin) en .env.staging');
  }
  const client = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { error: signInErr } = await client.auth.signInWithPassword({
    email: adminEmail,
    password: adminPassword,
  });
  if (signInErr) fail(`Login admin → ${signInErr.message}`);
  ok(`Sesión admin ${adminEmail}`);

  const idPerfil = await obtenerIdPerfilConsulta(client);
  ok(`Perfil consulta id=${idPerfil}`);

  const usuarios = await listarUsuariosEdge(client);
  const existe = usuarios.some((u) => (u.email ?? '').toLowerCase() === CONSULTA_EMAIL.toLowerCase());
  if (existe) {
    fail(
      `${CONSULTA_EMAIL} ya existe con otra contraseña. Cámbiela en Supabase (staging) o corrija ` +
        'E2E_SUPABASE_AUTH_PASSWORD_CONSULTA.',
    );
  }
  await crearUsuarioEdge(client, idPerfil);

  const role = await loginConsulta(supabaseUrl, supabaseAnonKey);
  if (role === null) fail(`Login consulta → no entra tras crearlo`);
  exigirRolConsulta(role);
}

main().catch((err) => fail(err instanceof Error ? err.message : String(err)));
