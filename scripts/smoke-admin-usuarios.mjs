/**
 * Smoke ADMIN-01 / SEC-11 — Edge Function admin-usuarios con sesiones reales de staging.
 *
 * Intenta operaciones que deben rechazarse y, sobre la cuenta de prueba de consulta, corrige el
 * nombre y desactiva el acceso; al terminar deja la cuenta como estaba (quedan los registros en
 * `auditoria_administracion`). Antes de probar la del último administrador comprueba que no
 * haya otro con acceso. No crea cuentas ni envía correos.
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

// SEC-13: datos validados en el servidor.
const alta = { accion: 'crear', email: 'smoke@erp-staging.test', nombre: 'Prueba Smoke' };
await esperar(
  'Una contraseña sin números se rechaza',
  admin.cliente,
  { ...alta, password: 'sololetras', idPerfil: destino?.id_perfil },
  400,
);
await esperar(
  'Quien no tiene contraseña temporal no usa el cambio inicial',
  consulta.cliente,
  { accion: 'cambiar_password_inicial', password: 'no-se-usa-123' },
  409,
);

const { error: logoError } = await admin.cliente.rpc('guardar_config_documento_liquidacion', {
  p_logo_url: 'https://otro.example/storage/v1/object/public/logos-empresa/1/logo.png',
});
if (logoError?.code !== '23514') fail('El documento aceptó un logo externo');
ok('El documento rechaza un logo externo');

// SEC-13: nombre, desactivación, cierre de sesión y registro.
const ficha = usuarios.find((u) => u.id === consulta.id);
if (!ficha) fail('La cuenta de consulta no aparece en el listado');
const desde = new Date(Date.now() - 60_000).toISOString();
const leePerfil = async () =>
  (await consulta.cliente.rpc('obtener_perfil_acceso_actual')).data ?? null;
const tieneAcceso = (perfil) => (Array.isArray(perfil) ? perfil.length > 0 : perfil != null);
if (!tieneAcceso(await leePerfil())) fail('Consulta debía tener acceso antes de la prueba');

let problema = null;
try {
  const { usuario } = await esperar(
    'Admin corrige el nombre',
    admin.cliente,
    { accion: 'editar', userId: consulta.id, nombre: 'Consulta Prueba Smoke' },
    200,
  );
  if (usuario.nombre !== 'Consulta Prueba Smoke' || usuario.idPerfil !== ficha.idPerfil) {
    problema = 'Editar el nombre alteró otro dato';
  }
  const r = await invocar(admin.cliente, { accion: 'desactivar', userId: consulta.id });
  if (r.status !== 200) problema = `Desactivar respondió ${r.status}`;
  else if (tieneAcceso(await leePerfil())) problema = 'Desactivado, siguió con acceso';
  else if (!(await consulta.cliente.auth.refreshSession()).error) {
    problema = 'Desactivado, pudo renovar la sesión';
  }
} finally {
  // Siempre se restaura, aunque algo de lo anterior falle.
  const alta2 = await invocar(admin.cliente, { accion: 'reactivar', userId: consulta.id });
  if (alta2.status !== 200) problema = 'ATENCIÓN: la cuenta de consulta quedó desactivada';
  if (ficha.nombre) {
    const n = await invocar(admin.cliente, {
      accion: 'editar',
      userId: consulta.id,
      nombre: ficha.nombre,
    });
    if (n.status !== 200) problema = 'ATENCIÓN: la cuenta de consulta quedó con otro nombre';
  }
}
if (problema) fail(problema);
ok('Desactivar corta el acceso y la sesión abierta; la cuenta quedó como estaba');
if (!ficha.nombre) console.warn('[smoke admin] WARN: la cuenta no tenía nombre; queda el de prueba');

const nueva = await sesion('_CONSULTA');
if (!tieneAcceso((await nueva.cliente.rpc('obtener_perfil_acceso_actual')).data)) {
  fail('Reactivada, la cuenta no recuperó el acceso');
}
ok('Reactivada, la cuenta recupera el acceso');

const registro = (cliente) =>
  cliente
    .from('auditoria_administracion')
    .select('accion, resultado, id_actor')
    .eq('id_usuario_objetivo', consulta.id)
    .gte('fecha', desde);
const { data: filas, error: registroError } = await registro(admin.cliente);
if (registroError) fail(`auditoria_administracion → ${registroError.code}`);
for (const accion of ['usuario_editar', 'usuario_desactivar', 'usuario_reactivar']) {
  if (!filas.some((f) => f.accion === accion && f.resultado === 'ok' && f.id_actor === admin.id)) {
    fail(`Falta el registro de ${accion}`);
  }
}
const { data: ajenas } = await registro(nueva.cliente);
if (ajenas?.length) fail('Consulta ve el registro de administración');
ok('El registro queda con su autor y consulta no lo ve');
