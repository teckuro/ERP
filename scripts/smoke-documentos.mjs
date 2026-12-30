/**
 * Smoke DOC-01: un archivo real sube, se abre y se elimina con la API de archivos.
 *
 * Corre solo contra staging. Deja en el historial de la ficha usada un «Documento agregado» y un
 * «Documento eliminado»; el archivo y su registro se borran.
 *
 * Variables en .env.staging: E2E_SUPABASE_AUTH_EMAIL y E2E_SUPABASE_AUTH_PASSWORD (perfil que
 * edita empleados). Con los pares *_CONSULTA prueba además que ese perfil no puede subir.
 */
import { createClient } from '@supabase/supabase-js';
import { cargarEntornoStaging } from './lib/entorno-staging.mjs';

cargarEntornoStaging();

const BUCKET = 'documentos-trabajador';
const PDF = Buffer.from('%PDF-1.4\n% Documento ficticio de prueba\n%%EOF\n');

const ok = (texto) => console.log(`[smoke documentos] OK: ${texto}`);
function exigir(condicion, texto) {
  if (!condicion) throw new Error(texto);
  ok(texto);
}
/** Solo el código y el mensaje: nunca la respuesta completa. */
function sinError(error, paso) {
  if (error) throw new Error(`${paso}: ${error.code ?? error.statusCode ?? ''} ${error.message}`);
}

async function entrar(email, password) {
  const cliente = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await cliente.auth.signInWithPassword({ email, password });
  sinError(error, 'inicio de sesión');
  return { cliente, empresa: data.user.app_metadata.id_empresa };
}

const subir = (cliente, ruta, contentType = 'application/pdf') =>
  cliente.storage.from(BUCKET).upload(ruta, PDF, { contentType, upsert: false });

async function probar() {
  const {
    E2E_SUPABASE_AUTH_EMAIL: email,
    E2E_SUPABASE_AUTH_PASSWORD: clave,
    E2E_SUPABASE_AUTH_EMAIL_CONSULTA: emailConsulta,
    E2E_SUPABASE_AUTH_PASSWORD_CONSULTA: claveConsulta,
  } = process.env;
  if (!email || !clave) {
    throw new Error('Faltan E2E_SUPABASE_AUTH_EMAIL y E2E_SUPABASE_AUTH_PASSWORD en .env.staging.');
  }
  const { cliente, empresa } = await entrar(email, clave);
  const { data: persona, error: errorPersona } = await cliente
    .from('persona')
    .select('id_persona')
    .eq('estado', 'ACTIVO')
    .is('paso_alta_avanzada', null)
    .order('id_persona')
    .limit(1)
    .maybeSingle();
  sinError(errorPersona, 'buscar una ficha');
  if (!persona) throw new Error('No hay una ficha activa para probar.');
  const carpeta = `${empresa}/${persona.id_persona}`;
  const ruta = `${carpeta}/${crypto.randomUUID()}.pdf`;

  let id = null;
  let subido = false;
  try {
    sinError((await subir(cliente, ruta)).error, 'subir');
    subido = true;
    ok('sube el archivo');
    const registro = await cliente.rpc('documento_trabajador_registrar', {
      p_ruta: ruta,
      p_tipo: 'otro',
      p_detalle: 'Prueba automática',
      p_vence_el: null,
    });
    sinError(registro.error, 'registrar');
    id = registro.data;

    const { data: fila, error: errorFila } = await cliente
      .from('documento_trabajador')
      .select('formato,bytes')
      .eq('id_documento', id)
      .single();
    sinError(errorFila, 'leer el registro');
    exigir(
      fila.formato === 'application/pdf' && fila.bytes === PDF.length,
      'queda registrado con su formato y tamaño reales',
    );

    const enlace = await cliente.storage.from(BUCKET).createSignedUrl(ruta, 60);
    sinError(enlace.error, 'pedir el enlace');
    const bajado = Buffer.from(await (await fetch(enlace.data.signedUrl)).arrayBuffer());
    exigir(bajado.equals(PDF), 'se abre con el enlace y es el mismo archivo');
    const publico = cliente.storage.from(BUCKET).getPublicUrl(ruta).data.publicUrl;
    exigir(!(await fetch(publico)).ok, 'sin enlace no se puede abrir');

    const otroFormato = await subir(cliente, `${carpeta}/${crypto.randomUUID()}.pdf`, 'text/html');
    exigir(otroFormato.error, 'rechaza un formato que no corresponde');

    if (emailConsulta && claveConsulta) {
      const consulta = await entrar(emailConsulta, claveConsulta);
      const intento = await subir(
        consulta.cliente,
        `${consulta.empresa}/${persona.id_persona}/${crypto.randomUUID()}.pdf`,
      );
      exigir(intento.error, 'el perfil de consulta no puede subir');
    } else {
      console.warn('[smoke documentos] AVISO: sin usuario de consulta, no se probó ese perfil.');
    }
  } finally {
    if (subido) {
      const borrado = await cliente.storage.from(BUCKET).remove([ruta]);
      sinError(borrado.error, 'borrar el archivo');
      if (id !== null) {
        const eliminado = await cliente.rpc('documento_trabajador_eliminar', { p_id: id });
        sinError(eliminado.error, 'eliminar el registro');
      }
    }
  }
  const resto = await cliente.from('documento_trabajador').select('id_documento').eq('ruta', ruta);
  sinError(resto.error, 'comprobar la eliminación');
  const enlaceFinal = await cliente.storage.from(BUCKET).createSignedUrl(ruta, 60);
  exigir(resto.data.length === 0 && enlaceFinal.error, 'se elimina el archivo y su registro');
}

probar().catch((error) => {
  console.error(`[smoke documentos] FALLÓ: ${error instanceof Error ? error.message : 'error'}`);
  process.exitCode = 1;
});
