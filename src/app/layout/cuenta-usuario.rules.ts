import type { User } from '@supabase/supabase-js';

const CORREO_DEMO = 'demo@demo.cl';

type UsuarioVisible = Pick<User, 'email' | 'user_metadata'> | null | undefined;

function nombreCompleto(user: UsuarioVisible): string {
  const nombre = (user?.user_metadata as Record<string, unknown> | undefined)?.['full_name'];
  return typeof nombre === 'string' ? nombre.trim() : '';
}

export function nombreVisible(user: UsuarioVisible): string {
  return nombreCompleto(user) || user?.email?.split('@')[0] || 'Usuario';
}

export function inicialesDe(user: UsuarioVisible): string {
  const partes = (nombreCompleto(user) || user?.email || 'U').trim().split(/\s+/).filter(Boolean);
  const letras = partes.length >= 2 ? `${partes[0][0]}${partes[1][0]}` : partes[0][0];
  return letras.toUpperCase();
}

/**
 * La cuenta demo la comparten todos, y a la demo de un cliente se entra con su enlace: a ninguna
 * se le ofrece cambiar la contraseña.
 */
export function esCuentaDemo(
  correo: string | null,
  ambiente: string | null,
  metadatos?: User['app_metadata'],
): boolean {
  if (metadatos?.['demo_vence']) return true;
  return ambiente === 'dev' && correo?.toLowerCase() === CORREO_DEMO;
}

/** Aviso con lo que queda de la demo; `null` si la cuenta no es de una demo. */
export function avisoVencimientoDemo(vence: unknown, ahora: Date): string | null {
  if (typeof vence !== 'string') return null;
  const faltan = Date.parse(vence) - ahora.getTime();
  if (Number.isNaN(faltan)) return null;
  if (faltan <= 0) return 'Su demo terminó.';
  const dias = Math.ceil(faltan / 86_400_000);
  return `${dias === 1 ? 'Queda 1 día' : `Quedan ${dias} días`}. Use solo datos ficticios.`;
}

/** Rechazo de la contraseña actual; avisa cuando queda poco para el bloqueo. */
export function textoClaveNoCoincide(intentosRestantes: number): string {
  if (intentosRestantes < 1 || intentosRestantes > 2) return 'No coincide.';
  return intentosRestantes === 1
    ? 'No coincide. Le queda 1 intento.'
    : `No coincide. Le quedan ${intentosRestantes} intentos.`;
}
