/**
 * DEMO-01: demo para clientes. Pública: quien llama aún no tiene cuenta.
 *
 * Acciones (POST JSON `{ accion, ... }`):
 * - solicitar { nombre, empresa, correo, telefono?, acepta, sitio }: registra y entrega el enlace.
 * - abrir { token }: crea la empresa ficticia, o vuelve a la ya creada, y devuelve un pase de un
 *   solo uso para iniciar sesión (`verifyOtp`).
 * - volver { correo, codigo }: el mismo pase, para una demo ya abierta.
 *
 * Solo funciona con `ERP_AMBIENTE=dev`: en producción responde 404 aunque se despliegue por error.
 *
 * Entrega del enlace:
 * - Con `RESEND_API_KEY` y `ERP_DEMO_REMITENTE`: por correo.
 * - Sin ellos (hoy, sin dominio propio): en la respuesta, para mostrarlo en pantalla, junto a un
 *   código personal. Como el correo no queda comprobado, a una demo ya abierta se vuelve con ese
 *   código o con el enlace original. `conCodigo` dice que la pantalla sabe mostrarlo: la de `demo`
 *   puede ser anterior.
 *
 * Los límites viven en la base (supabase/demo/demo.sql).
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

import { corsPreflightResponse, resolveCors } from '../_shared/cors.ts';
import {
  correoDemo,
  enlaceDemo,
  esToken,
  huella,
  huellaConClave,
  ipDeSolicitud,
  leerCodigo,
  nuevoCodigo,
  nuevoToken,
  revisarSolicitud,
} from '../_shared/demo.ts';
import { detalleErrorParaLog, errorEmail } from '../_shared/usuarios.ts';

// deno-lint-ignore no-explicit-any
type AdminClient = any;
type Responder = (cuerpo: unknown, status?: number) => Response;

const NO_DISPONIBLE = 'La demo no está disponible. Intente nuevamente en unos minutos.';
const NO_COINCIDE = 'El correo o el código no coinciden con una demo abierta.';
const LIMITE_IP = 'Hubo muchos intentos desde su conexión. Intente mañana.';
const CUPO = 'Hoy no quedan demos disponibles. Intente nuevamente mañana.';

console.info('demo: worker started');

Deno.serve(async (req) => {
  const { allowed, headers } = resolveCors(req);
  if (req.method === 'OPTIONS') return corsPreflightResponse(req);

  const responder: Responder = (cuerpo, status = 200) =>
    new Response(JSON.stringify(cuerpo), {
      status,
      headers: { ...headers, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });

  if (Deno.env.get('ERP_AMBIENTE')?.trim().toLowerCase() !== 'dev') {
    return responder({ error: 'No existe' }, 404);
  }
  // El enlace se arma con el origen, así que tiene que venir y estar en la lista.
  const origen = req.headers.get('Origin');
  if (!allowed || !origen) return responder({ error: 'Origen no permitido' }, 403);
  if (req.method !== 'POST') return responder({ error: 'Método no permitido' }, 405);

  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRole = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!url || !serviceRole) return responder({ error: NO_DISPONIBLE }, 503);

  let cuerpo: Record<string, unknown>;
  try {
    const recibido: unknown = await req.json();
    if (typeof recibido !== 'object' || recibido === null) throw new Error('cuerpo');
    cuerpo = recibido as Record<string, unknown>;
  } catch {
    return responder({ error: 'Cuerpo JSON inválido' }, 400);
  }

  const admin = createClient(url, serviceRole, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  // Después de responder: quien pide su demo no espera por los archivos de otra.
  // deno-lint-ignore no-explicit-any
  (globalThis as any).EdgeRuntime?.waitUntil(borrarArchivosPendientes(admin));
  try {
    if (cuerpo['accion'] === 'solicitar') {
      return await solicitar(
        admin,
        cuerpo,
        ipDeSolicitud(req.headers),
        origen,
        serviceRole,
        responder,
      );
    }
    if (cuerpo['accion'] === 'abrir') return await abrir(admin, cuerpo['token'], responder);
    if (cuerpo['accion'] === 'volver') {
      const ipHash = await huellaConClave(ipDeSolicitud(req.headers), serviceRole);
      return await volver(admin, cuerpo, ipHash, responder);
    }
    return responder({ error: 'Acción no reconocida' }, 400);
  } catch (error) {
    console.error('demo', detalleErrorParaLog(error));
    return responder({ error: NO_DISPONIBLE }, 500);
  }
});

/** Documentos de demos ya vencidas. Si falla, quedan anotados para la próxima llamada. */
async function borrarArchivosPendientes(admin: AdminClient): Promise<void> {
  try {
    const { data, error } = await admin.rpc('demo_archivos_por_borrar');
    if (error) throw error;
    const rutas = (data ?? []).map((fila: { ruta: string }) => fila.ruta);
    if (!rutas.length) return;
    const { error: errorBorrado } = await admin.storage.from('documentos-trabajador').remove(rutas);
    if (errorBorrado) throw errorBorrado;
    const { error: errorLista } = await admin.rpc('demo_archivos_revisar', { p_rutas: rutas });
    if (errorLista) throw errorLista;
  } catch (error) {
    console.error('demo: archivos pendientes', detalleErrorParaLog(error));
  }
}

async function solicitar(
  admin: AdminClient,
  cuerpo: Record<string, unknown>,
  ip: string,
  origen: string,
  clave: string,
  responder: Responder,
): Promise<Response> {
  const revisada = revisarSolicitud(cuerpo);
  if (!revisada.ok) {
    return revisada.robot ? responder({ ok: true }) : responder({ error: revisada.error }, 400);
  }

  const { datos } = revisada;
  const token = nuevoToken();
  const tokenHash = await huella(token);
  const resendKey = Deno.env.get('RESEND_API_KEY')?.trim();
  const remitente = Deno.env.get('ERP_DEMO_REMITENTE')?.trim();
  const porCorreo = Boolean(resendKey && remitente);
  const codigo = !porCorreo && cuerpo['conCodigo'] === true ? nuevoCodigo() : null;
  const { data: estado, error } = await admin.rpc('demo_solicitar', {
    p_correo: datos.correo,
    p_nombre: datos.nombre,
    p_empresa: datos.empresa,
    p_telefono: datos.telefono,
    p_ip_hash: await huellaConClave(ip, clave),
    p_token_hash: tokenHash,
    p_codigo: codigo,
    p_por_correo: porCorreo,
  });
  if (error) throw error;

  if (estado === 'limite_ip') return responder({ error: LIMITE_IP }, 429);
  if (estado === 'con_codigo') {
    return responder(
      {
        error: 'Este correo ya tiene una demo. Entre con el enlace que recibió al crearla.',
        codigo: 'con_codigo',
      },
      409,
    );
  }
  if (estado === 'cupo') return responder({ error: CUPO }, 503);

  const enlace = enlaceDemo(origen, token);
  if (!porCorreo) {
    if (estado === 'reenvio') return responder({ ok: true, enlace });
    return estado === 'enviar'
      ? responder({ ok: true, enlace, ...(codigo ? { codigo } : {}) })
      : responder({ error: 'Este correo ya usó su demo o pidió demasiados enlaces hoy.' }, 409);
  }

  // Misma respuesta se envíe o no: la pantalla no revela quién ya pidió una demo.
  if (estado !== 'enviar' && estado !== 'reenvio') return responder({ ok: true });
  const { asunto, html, texto } = correoDemo(datos.nombre, enlace);
  const envio = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: remitente,
      to: [datos.correo],
      subject: asunto,
      html,
      text: texto,
    }),
  }).catch(() => null);
  if (!envio?.ok) {
    console.error('demo: el correo no salió', envio?.status ?? 'sin conexión');
    await admin.rpc('demo_envio_fallido', { p_token_hash: tokenHash });
    return responder({ error: 'No pudimos enviar el correo. Intente nuevamente.' }, 502);
  }
  return responder({ ok: true });
}

async function abrir(admin: AdminClient, token: unknown, responder: Responder): Promise<Response> {
  const noSirve = () =>
    responder({ error: 'El enlace venció o ya no es válido.', codigo: 'enlace' }, 410);
  if (!esToken(token)) return noSirve();

  const { data, error } = await admin
    .rpc('demo_abrir', { p_token_hash: await huella(token) })
    .single();
  if (error) throw error;
  if (data.estado === 'cupo') return responder({ error: CUPO }, 503);
  if (data.estado !== 'ok') return noSirve();

  return responder({ ok: true, pase: await crearPase(admin, data.correo) });
}

async function volver(
  admin: AdminClient,
  cuerpo: Record<string, unknown>,
  ipHash: string,
  responder: Responder,
): Promise<Response> {
  const correo = typeof cuerpo['correo'] === 'string' ? cuerpo['correo'].trim().toLowerCase() : '';
  const codigo = leerCodigo(cuerpo['codigo']);
  if (errorEmail(correo) || !codigo) return responder({ error: NO_COINCIDE }, 401);

  const { data: estado, error } = await admin.rpc('demo_volver', {
    p_correo: correo,
    p_codigo: codigo,
    p_ip_hash: ipHash,
  });
  if (error) throw error;
  if (estado === 'limite_ip') return responder({ error: LIMITE_IP }, 429);
  if (estado !== 'ok') return responder({ error: NO_COINCIDE }, 401);
  return responder({ ok: true, pase: await crearPase(admin, correo) });
}

/** No envía ningún correo: solo genera el pase de un uso. */
async function crearPase(admin: AdminClient, correo: string): Promise<string> {
  const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email: correo });
  if (error) throw error;
  return data.properties.hashed_token;
}
