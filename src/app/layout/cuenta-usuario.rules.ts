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

/** La cuenta demo la comparten todos: no se le ofrece cambiar la contraseña. */
export function esCuentaDemo(correo: string | null, ambiente: string | null): boolean {
  return ambiente === 'dev' && correo?.toLowerCase() === CORREO_DEMO;
}

/** Rechazo de la contraseña actual; avisa cuando queda poco para el bloqueo. */
export function textoClaveNoCoincide(intentosRestantes: number): string {
  if (intentosRestantes < 1 || intentosRestantes > 2) return 'No coincide.';
  return intentosRestantes === 1
    ? 'No coincide. Le queda 1 intento.'
    : `No coincide. Le quedan ${intentosRestantes} intentos.`;
}
