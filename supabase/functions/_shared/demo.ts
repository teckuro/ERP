/**
 * DEMO-01: validación y textos de la demo para clientes. Lógica pura (sin Deno),
 * con pruebas en `demo.test.mjs`.
 */
import { errorEmail, errorNombre } from './usuarios.ts';

export interface SolicitudDemo {
  correo: string;
  nombre: string;
  empresa: string;
  telefono: string;
}

export type SolicitudRevisada =
  | { ok: true; datos: SolicitudDemo }
  /** `robot`: llenó el campo que las personas no ven. Se responde igual que a cualquiera. */
  | { ok: false; robot: true }
  | { ok: false; robot: false; error: string };

const texto = (valor: unknown): string => (typeof valor === 'string' ? valor.trim() : '');

export function revisarSolicitud(cuerpo: Record<string, unknown>): SolicitudRevisada {
  if (texto(cuerpo['sitio']) !== '') return { ok: false, robot: true };

  const datos: SolicitudDemo = {
    correo: texto(cuerpo['correo']).toLowerCase(),
    nombre: texto(cuerpo['nombre']),
    empresa: texto(cuerpo['empresa']),
    telefono: texto(cuerpo['telefono']),
  };
  const error =
    errorNombre(datos.nombre) ??
    errorEmpresa(datos.empresa) ??
    errorEmail(datos.correo) ??
    errorTelefono(datos.telefono) ??
    (cuerpo['acepta'] === true ? null : 'Debe aceptar el uso de sus datos.');
  return error ? { ok: false, robot: false, error } : { ok: true, datos };
}

function errorEmpresa(valor: string): string | null {
  if (valor.length < 2 || valor.length > 120) {
    return 'La empresa debe tener entre 2 y 120 caracteres.';
  }
  return /[\u0000-\u001f\u007f<>]/.test(valor)
    ? 'La empresa tiene caracteres no permitidos.'
    : null;
}

function errorTelefono(valor: string): string | null {
  return valor === '' || /^\+?[0-9 ()-]{8,20}$/.test(valor) ? null : 'Teléfono no válido.';
}

/** 256 bits al azar en base64url. */
export function esToken(valor: unknown): valor is string {
  return typeof valor === 'string' && /^[A-Za-z0-9_-]{43}$/.test(valor);
}

export function nuevoToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

const enHex = (datos: ArrayBuffer): string =>
  Array.from(new Uint8Array(datos), (b) => b.toString(16).padStart(2, '0')).join('');

export async function huella(valor: string): Promise<string> {
  return enHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(valor)));
}

/** Con clave: sin ella, probar todas las IP posibles revelaría la original. */
export async function huellaConClave(valor: string, clave: string): Promise<string> {
  const llave = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(clave),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return enHex(await crypto.subtle.sign('HMAC', llave, new TextEncoder().encode(valor)));
}

/**
 * IP de quien llama. Primero la que pone Cloudflare: el comienzo de `x-forwarded-for` lo puede
 * escribir el propio cliente.
 */
export function ipDeSolicitud(headers: Headers): string {
  return (
    headers.get('cf-connecting-ip')?.trim() ||
    headers.get('x-real-ip')?.trim() ||
    headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'desconocida'
  );
}

/** El token va tras «#»: el navegador no lo envía al servidor ni a otros sitios. */
export function enlaceDemo(origen: string, token: string): string {
  return `${origen}/abrir-demo#${token}`;
}

const escapar = (valor: string): string =>
  valor
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

export function correoDemo(
  nombre: string,
  enlace: string,
): { asunto: string; html: string; texto: string } {
  const intro = 'Su demo del ERP de remuneraciones está lista. Tiene 14 días para probarla.';
  const aviso = 'Abra el enlace dentro de 3 días. Use solo datos ficticios de trabajadores.';
  return {
    asunto: 'Su demo del ERP de remuneraciones',
    texto: `Hola, ${nombre}:\n\n${intro}\n\n${enlace}\n\n${aviso}`,
    html:
      `<p>Hola, ${escapar(nombre)}:</p><p>${intro}</p>` +
      `<p><a href="${escapar(enlace)}">Abrir mi demo</a></p><p>${aviso}</p>`,
  };
}
