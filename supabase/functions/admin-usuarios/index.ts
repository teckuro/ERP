/**
 * ADMIN-01: administración de usuarios del ERP.
 *
 * Requiere JWT de un administrador del sistema vigente: lo decide la base con
 * `erp_es_admin_sistema()` (SEC-11), no el rol del token. Opera solo sobre usuarios de la misma empresa
 * (`app_metadata.id_empresa`) usando la Admin API con service role.
 *
 * Acciones (POST JSON `{ accion, ... }`):
 * - listar
 * - crear { email, password, nombre, idPerfil }
 * - editar { userId, nombre?, idPerfil? }
 * - asignar_perfil { userId, idPerfil } (la usa la pantalla anterior a SEC-13)
 * - enviar_recuperacion { userId }: correo con el enlace para definir otra contraseña
 * - desactivar { userId }: bloquea la cuenta y cierra sus sesiones
 * - reactivar { userId }
 *
 * Y una sobre la propia cuenta, sin ser administrador:
 * - cambiar_password_inicial { password }
 *
 * Todo cambio queda en `auditoria_administracion` (SEC-13).
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import type { User } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

import { corsPreflightResponse, resolveCors } from '../_shared/cors.ts';
import {
  detalleErrorParaLog,
  errorEmail,
  errorNombre,
  errorPassword,
  esUuid,
} from '../_shared/usuarios.ts';

const ROLES_BASE_VALIDOS = new Set([
  'admin_sistema',
  'admin_remuneraciones',
  'operador_remuneraciones',
  'consulta_remuneraciones',
]);

interface AccionPayload {
  accion?: string;
  email?: string;
  password?: string;
  nombre?: string;
  idPerfil?: number;
  userId?: string;
}

interface UsuarioResumen {
  id: string;
  email: string | null;
  nombre: string | null;
  rol: string | null;
  idPerfil: number | null;
  desactivado: boolean;
  debeCambiarPassword: boolean;
  ultimoAcceso: string | null;
  creadoEn: string | null;
}

type CorsHeaders = Record<string, string>;

function jsonResponse(corsHeaders: CorsHeaders, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

console.info('admin-usuarios: worker started');

Deno.serve(async (req) => {
  const { allowed, headers: corsHeaders } = resolveCors(req);

  if (req.method === 'OPTIONS') {
    return corsPreflightResponse(req);
  }

  // Origen presente y no permitido: rechazar. Sin Origin (curl/scripts) se permite.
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

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return jsonResponse(corsHeaders, { error: 'Función no configurada en el servidor' }, 503);
  }

  const supabaseCaller = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: authHeader } },
  });

  const {
    data: { user: caller },
    error: authError,
  } = await supabaseCaller.auth.getUser();
  if (authError || !caller) {
    return jsonResponse(corsHeaders, { error: 'Sesión inválida' }, 401);
  }

  // SEC-13: límite por usuario en la base. Si no se puede comprobar, se rechaza.
  const { data: espera, error: limiteError } = await supabaseCaller.rpc(
    'administracion_consumir_operacion',
  );
  if (limiteError || typeof espera !== 'number') {
    console.error('admin-usuarios limite', detalleErrorParaLog(limiteError));
    return jsonResponse(corsHeaders, { error: 'No fue posible completar la operación' }, 503);
  }
  if (espera > 0) {
    return jsonResponse(
      { ...corsHeaders, 'Retry-After': String(espera) },
      {
        error: 'Demasiadas operaciones administrativas. Espere un momento e intente nuevamente.',
      },
      429,
    );
  }

  let body: AccionPayload;
  try {
    const recibido: unknown = await req.json();
    if (typeof recibido !== 'object' || recibido === null) throw new Error('cuerpo');
    body = recibido as AccionPayload;
  } catch {
    return jsonResponse(corsHeaders, { error: 'Cuerpo JSON inválido' }, 400);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Sobre la propia cuenta: quien tiene contraseña temporal aún no tiene ningún permiso.
  if (body.accion === 'cambiar_password_inicial') {
    try {
      const sinSesion = createClient(supabaseUrl, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      return await cambiarPasswordInicial(admin, sinSesion, caller, body.password, corsHeaders);
    } catch (err) {
      console.error('admin-usuarios cambiar_password_inicial', detalleErrorParaLog(err));
      return jsonResponse(corsHeaders, { error: 'No fue posible completar la operación' }, 500);
    }
  }

  const callerMeta = (caller.app_metadata ?? {}) as Record<string, unknown>;
  const { data: esAdmin, error: permisoError } = await supabaseCaller.rpc('erp_es_admin_sistema');
  if (permisoError || esAdmin !== true) {
    return jsonResponse(corsHeaders, { error: 'Requiere permisos de administrador del sistema' }, 403);
  }

  const idEmpresa = parseIdEmpresa(callerMeta['id_empresa'] ?? callerMeta['idEmpresa']);
  if (idEmpresa == null) {
    return jsonResponse(corsHeaders, { error: 'Su sesión no tiene empresa asignada' }, 403);
  }

  const ctx: Contexto = { admin, idEmpresa, actor: caller.id, corsHeaders };

  try {
    switch (body.accion) {
      case 'listar':
        return jsonResponse(corsHeaders, { usuarios: await listarUsuarios(admin, idEmpresa) });
      case 'crear':
        return await crearUsuario(ctx, body);
      case 'editar':
        return await editarUsuario(ctx, body);
      case 'asignar_perfil':
        return await editarUsuario(ctx, { userId: body.userId, idPerfil: body.idPerfil ?? 0 });
      case 'enviar_recuperacion':
        return await enviarRecuperacion(ctx, body.userId, req.headers.get('Origin'));
      case 'desactivar':
        return await cambiarBloqueo(ctx, body.userId, true);
      case 'reactivar':
        return await cambiarBloqueo(ctx, body.userId, false);
      default:
        return jsonResponse(corsHeaders, { error: 'Acción no reconocida' }, 400);
    }
  } catch (err) {
    console.error('admin-usuarios', detalleErrorParaLog(err));
    return jsonResponse(corsHeaders, { error: 'No fue posible completar la operación' }, 500);
  }
});

// deno-lint-ignore no-explicit-any
type AdminClient = any;

interface Contexto {
  admin: AdminClient;
  idEmpresa: number;
  actor: string;
  corsHeaders: CorsHeaders;
}

interface Registro {
  accion: string;
  objetivo?: string;
  /** Solo ids internos y marcas: nunca correo, nombre ni contraseña. */
  detalle?: Record<string, unknown>;
}

/**
 * Deja registro antes de tocar la cuenta y lo cierra con el resultado. Si no se puede
 * registrar, la operación no se hace.
 */
async function auditar<T extends { data?: unknown; error: unknown }>(
  { admin, idEmpresa, actor }: Omit<Contexto, 'corsHeaders'>,
  { accion, objetivo, detalle }: Registro,
  operacion: () => Promise<T>,
): Promise<T> {
  const { data: fila, error } = await admin
    .from('auditoria_administracion')
    .insert({
      id_empresa: idEmpresa,
      id_actor: actor,
      accion,
      id_usuario_objetivo: objetivo ?? null,
      detalle: detalle ?? {},
      resultado: 'pendiente',
    })
    .select('id_auditoria')
    .single();
  if (error) throw error;

  let resultado: T | null = null;
  try {
    resultado = await operacion();
    return resultado;
  } finally {
    const creado = (resultado?.data as { user?: { id?: string } } | null | undefined)?.user?.id;
    const { error: cierreError } = await admin
      .from('auditoria_administracion')
      .update({
        resultado: resultado && !resultado.error ? 'ok' : 'error',
        id_usuario_objetivo: objetivo ?? creado ?? null,
      })
      .eq('id_auditoria', fila.id_auditoria);
    // La operación ya ocurrió: queda «pendiente» en el registro y se avisa en el log.
    if (cierreError) {
      console.error('admin-usuarios auditoria', fila.id_auditoria, detalleErrorParaLog(cierreError));
    }
  }
}

async function listarUsuarios(admin: AdminClient, idEmpresa: number): Promise<UsuarioResumen[]> {
  const { data, error } = await admin.rpc('erp_usuarios_empresa', { p_id_empresa: idEmpresa });
  if (error) throw error;
  return ((data ?? []) as User[]).map(mapUsuario);
}

async function crearUsuario(ctx: Contexto, body: AccionPayload): Promise<Response> {
  const { admin, idEmpresa, corsHeaders } = ctx;
  const invalido =
    errorEmail(body.email) ?? errorNombre(body.nombre) ?? errorPassword(body.password);
  if (invalido) return jsonResponse(corsHeaders, { error: invalido }, 400);

  const perfil = await obtenerPerfil(admin, idEmpresa, body.idPerfil);
  if (!perfil) {
    return jsonResponse(corsHeaders, { error: 'Debe indicar un perfil válido' }, 400);
  }

  const { data, error } = await auditar(
    ctx,
    { accion: 'usuario_crear', detalle: { id_perfil: perfil.id_perfil, rol: perfil.rol_base } },
    () =>
      admin.auth.admin.createUser({
        email: body.email!.trim().toLowerCase(),
        password: body.password,
        email_confirm: true,
        user_metadata: { full_name: body.nombre!.trim() },
        app_metadata: {
          id_empresa: idEmpresa,
          role: perfil.rol_base,
          id_perfil: perfil.id_perfil,
          // La base no da acceso a nada mientras siga en true (sec_acceso_actual).
          debe_cambiar_password: true,
        },
      }),
  );
  if (error) {
    if (error.code === 'email_exists' || /already.*registered|exists/i.test(String(error.message))) {
      return jsonResponse(corsHeaders, { error: 'Ya existe un usuario con ese correo' }, 409);
    }
    if (error.code === 'weak_password') {
      return jsonResponse(corsHeaders, { error: PASSWORD_DEBIL }, 400);
    }
    throw error;
  }

  return jsonResponse(corsHeaders, { ok: true, usuario: mapUsuario(data.user as User) });
}

/** Corrige el nombre, cambia el perfil o ambas cosas en una sola escritura. */
async function editarUsuario(ctx: Contexto, body: AccionPayload): Promise<Response> {
  const { admin, idEmpresa, corsHeaders } = ctx;
  const cambiaNombre = body.nombre !== undefined;
  const cambiaPerfil = body.idPerfil !== undefined;
  if (!cambiaNombre && !cambiaPerfil) {
    return jsonResponse(corsHeaders, { error: 'No hay cambios que guardar' }, 400);
  }
  const invalido = cambiaNombre ? errorNombre(body.nombre) : null;
  if (invalido) return jsonResponse(corsHeaders, { error: invalido }, 400);

  const objetivo = await obtenerUsuarioEmpresa(admin, idEmpresa, body.userId);
  if (!objetivo) return jsonResponse(corsHeaders, { error: 'Usuario no encontrado' }, 404);

  const perfil = cambiaPerfil ? await obtenerPerfil(admin, idEmpresa, body.idPerfil) : null;
  if (cambiaPerfil && !perfil) {
    return jsonResponse(corsHeaders, { error: 'Debe indicar un perfil válido' }, 400);
  }
  if (
    perfil &&
    perfil.rol_base !== 'admin_sistema' &&
    !(await quedaOtroAdmin(admin, idEmpresa, objetivo.id))
  ) {
    return jsonResponse(corsHeaders, { error: SIN_OTRO_ADMIN }, 409);
  }

  const { data, error } = await auditar(
    ctx,
    {
      accion: 'usuario_editar',
      objetivo: objetivo.id,
      detalle: {
        cambia_nombre: cambiaNombre,
        ...(perfil
          ? {
              id_perfil_antes: objetivo.app_metadata?.['id_perfil'] ?? null,
              id_perfil_despues: perfil.id_perfil,
              rol_despues: perfil.rol_base,
            }
          : {}),
      },
    },
    () =>
      admin.auth.admin.updateUserById(objetivo.id, {
        ...(cambiaNombre
          ? { user_metadata: { ...(objetivo.user_metadata ?? {}), full_name: body.nombre!.trim() } }
          : {}),
        ...(perfil
          ? {
              app_metadata: {
                ...(objetivo.app_metadata ?? {}),
                role: perfil.rol_base,
                id_perfil: perfil.id_perfil,
              },
            }
          : {}),
      }),
  );
  if (error) throw error;

  return jsonResponse(corsHeaders, { ok: true, usuario: mapUsuario(data.user as User) });
}

async function enviarRecuperacion(
  ctx: Contexto,
  userId: string | undefined,
  origen: string | null,
): Promise<Response> {
  const { admin, idEmpresa, corsHeaders } = ctx;
  // El enlace vuelve a la misma pantalla: `origen` ya pasó por la lista de CORS.
  if (!origen) return jsonResponse(corsHeaders, { error: 'Origen no permitido' }, 403);
  const objetivo = await obtenerUsuarioEmpresa(admin, idEmpresa, userId);
  if (!objetivo?.email) {
    return jsonResponse(corsHeaders, { error: 'Usuario no encontrado' }, 404);
  }
  const usuario = mapUsuario(objetivo);
  if (usuario.desactivado) {
    return jsonResponse(corsHeaders, { error: 'Reactive el acceso antes de enviar el enlace' }, 409);
  }

  const { error } = await auditar(
    ctx,
    { accion: 'usuario_enviar_recuperacion', objetivo: objetivo.id },
    () =>
      admin.auth.resetPasswordForEmail(objetivo.email, {
        redirectTo: `${origen}/actualizar-contrasena`,
      }),
  );
  if (error) {
    console.error('admin-usuarios enviar_recuperacion', detalleErrorParaLog(error));
    return jsonResponse(
      corsHeaders,
      { error: 'No fue posible enviar el correo. Espere unos minutos e intente nuevamente.' },
      502,
    );
  }
  return jsonResponse(corsHeaders, { ok: true, usuario });
}

/** Primer ingreso: la persona reemplaza la contraseña temporal y recién ahí obtiene acceso. */
async function cambiarPasswordInicial(
  admin: AdminClient,
  sinSesion: AdminClient,
  caller: User,
  password: unknown,
  corsHeaders: CorsHeaders,
): Promise<Response> {
  const idEmpresa = parseIdEmpresa(caller.app_metadata?.['id_empresa']);
  if (caller.app_metadata?.['debe_cambiar_password'] !== true || idEmpresa == null) {
    return jsonResponse(corsHeaders, { error: 'Su cuenta no tiene una contraseña temporal' }, 409);
  }
  if (mapUsuario(caller).desactivado) {
    return jsonResponse(corsHeaders, { error: 'Su acceso está desactivado' }, 403);
  }
  const invalida = errorPassword(password);
  if (invalida) return jsonResponse(corsHeaders, { error: invalida }, 400);

  // Auth no compara con la anterior: si la «nueva» permite entrar, es la misma.
  const { data: repetida, error: ingresoError } = await sinSesion.auth.signInWithPassword({
    email: caller.email,
    password,
  });
  if (repetida?.session) {
    await sinSesion.auth.signOut({ scope: 'local' });
    return jsonResponse(
      corsHeaders,
      { error: 'La nueva contraseña debe ser distinta de la temporal' },
      400,
    );
  }
  if (ingresoError?.code !== 'invalid_credentials') throw ingresoError;

  const { error } = await auditar(
    { admin, idEmpresa, actor: caller.id },
    { accion: 'usuario_cambiar_password_inicial', objetivo: caller.id },
    () =>
      admin.auth.admin.updateUserById(caller.id, {
        password,
        app_metadata: { ...(caller.app_metadata ?? {}), debe_cambiar_password: false },
      }),
  );
  if (error?.code === 'weak_password') {
    return jsonResponse(corsHeaders, { error: PASSWORD_DEBIL }, 400);
  }
  if (error) throw error;
  return jsonResponse(corsHeaders, { ok: true });
}

async function cambiarBloqueo(
  ctx: Contexto,
  userId: string | undefined,
  bloquear: boolean,
): Promise<Response> {
  const { admin, idEmpresa, actor, corsHeaders } = ctx;
  const objetivo = await obtenerUsuarioEmpresa(admin, idEmpresa, userId);
  if (!objetivo) {
    return jsonResponse(corsHeaders, { error: 'Usuario no encontrado' }, 404);
  }
  if (bloquear && objetivo.id === actor) {
    return jsonResponse(corsHeaders, { error: 'No puede desactivar su propia cuenta' }, 400);
  }
  if (bloquear && !(await quedaOtroAdmin(admin, idEmpresa, objetivo.id))) {
    return jsonResponse(corsHeaders, { error: SIN_OTRO_ADMIN }, 409);
  }

  const { data, error } = await auditar(
    ctx,
    { accion: bloquear ? 'usuario_desactivar' : 'usuario_reactivar', objetivo: objetivo.id },
    () =>
      admin.auth.admin.updateUserById(objetivo.id, {
        ban_duration: bloquear ? '87600h' : 'none',
      }),
  );
  if (error) throw error;

  if (bloquear) {
    // La base ya le niega todo (sec_acceso_actual); esto además corta la sesión abierta.
    const { error: sesionesError } = await admin.rpc('erp_cerrar_sesiones_usuario', {
      p_id_empresa: idEmpresa,
      p_id_usuario: objetivo.id,
    });
    if (sesionesError) {
      console.error('admin-usuarios sesiones', detalleErrorParaLog(sesionesError));
    }
  }

  return jsonResponse(corsHeaders, { ok: true, usuario: mapUsuario(data.user as User) });
}

const PASSWORD_DEBIL =
  'Esa contraseña es fácil de adivinar o aparece en filtraciones conocidas. Use otra.';

const SIN_OTRO_ADMIN =
  'La empresa quedaría sin administrador del sistema. Asigne ese nivel a otro usuario antes de hacer este cambio.';

/** ¿Queda un administrador del sistema con acceso, sin contar a `userId`? */
async function quedaOtroAdmin(
  admin: AdminClient,
  idEmpresa: number,
  userId: string,
): Promise<boolean> {
  const { data, error } = await admin.rpc('erp_admins_activos', {
    p_id_empresa: idEmpresa,
    p_excluir: userId,
  });
  if (error) throw error;
  return Number(data) > 0;
}

async function obtenerUsuarioEmpresa(
  admin: AdminClient,
  idEmpresa: number,
  userId: string | undefined,
): Promise<User | null> {
  if (!esUuid(userId)) return null;
  const { data, error } = await admin.auth.admin.getUserById(userId);
  if (error || !data?.user) return null;
  const meta = (data.user.app_metadata ?? {}) as Record<string, unknown>;
  if (parseIdEmpresa(meta['id_empresa'] ?? meta['idEmpresa']) !== idEmpresa) return null;
  return data.user as User;
}

async function obtenerPerfil(
  admin: AdminClient,
  idEmpresa: number,
  idPerfil: number | undefined,
): Promise<{ id_perfil: number; rol_base: string } | null> {
  if (!Number.isFinite(idPerfil) || (idPerfil ?? 0) <= 0) return null;
  const { data, error } = await admin
    .from('perfil_acceso')
    .select('id_perfil, rol_base, activo')
    .eq('id_perfil', idPerfil)
    .eq('id_empresa', idEmpresa)
    .maybeSingle();
  if (error || !data || !data.activo || !ROLES_BASE_VALIDOS.has(data.rol_base)) return null;
  return { id_perfil: data.id_perfil, rol_base: data.rol_base };
}

function mapUsuario(u: User): UsuarioResumen {
  const appMeta = (u.app_metadata ?? {}) as Record<string, unknown>;
  const userMeta = (u.user_metadata ?? {}) as Record<string, unknown>;
  const bannedUntil = (u as unknown as Record<string, unknown>)['banned_until'];
  const desactivado =
    typeof bannedUntil === 'string' && Date.parse(bannedUntil) > Date.now();
  const idPerfilRaw = appMeta['id_perfil'];
  const idPerfil =
    typeof idPerfilRaw === 'number'
      ? idPerfilRaw
      : typeof idPerfilRaw === 'string' && idPerfilRaw.trim()
        ? Number(idPerfilRaw)
        : null;
  return {
    id: u.id,
    email: u.email ?? null,
    nombre: typeof userMeta['full_name'] === 'string' ? (userMeta['full_name'] as string) : null,
    rol: typeof appMeta['role'] === 'string' ? (appMeta['role'] as string) : null,
    idPerfil: Number.isFinite(idPerfil) ? (idPerfil as number) : null,
    desactivado,
    debeCambiarPassword: appMeta['debe_cambiar_password'] === true,
    ultimoAcceso: u.last_sign_in_at ?? null,
    creadoEn: u.created_at ?? null,
  };
}

function parseIdEmpresa(raw: unknown): number | null {
  if (raw == null) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}
