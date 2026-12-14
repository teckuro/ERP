/**
 * ADMIN-01 / SEC-13: validación de los datos de una cuenta. Lógica pura (sin Deno),
 * con pruebas en `usuarios.test.mjs`. Cada función devuelve el motivo del rechazo o null.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function errorPassword(valor: unknown): string | null {
  if (typeof valor !== 'string' || valor.length < 8) {
    return 'La contraseña debe tener al menos 8 caracteres.';
  }
  // bcrypt ignora lo que pasa de 72 bytes.
  if (new TextEncoder().encode(valor).length > 72) {
    return 'La contraseña no puede superar 72 caracteres.';
  }
  if (!/[A-Za-z]/.test(valor) || !/[0-9]/.test(valor)) {
    return 'La contraseña debe tener letras y números.';
  }
  return null;
}

export function errorNombre(valor: unknown): string | null {
  const nombre = typeof valor === 'string' ? valor.trim() : '';
  if (nombre.length < 3) return 'El nombre debe tener al menos 3 caracteres.';
  if (nombre.length > 120) return 'El nombre no puede superar 120 caracteres.';
  if (/[\u0000-\u001f\u007f<>]/.test(nombre)) return 'El nombre tiene caracteres no permitidos.';
  return null;
}

export function errorEmail(valor: unknown): string | null {
  const email = typeof valor === 'string' ? valor.trim() : '';
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ? null
    : 'Correo no válido.';
}

export function esUuid(valor: unknown): valor is string {
  return typeof valor === 'string' && UUID_RE.test(valor);
}

/** Qué falló, sin el mensaje: el de Auth puede traer el correo de la persona. */
export function detalleErrorParaLog(error: unknown): string {
  if (typeof error !== 'object' || error === null) return 'desconocido';
  const { name, code, status } = error as Record<string, unknown>;
  return (
    [name, code, status].filter((v) => typeof v === 'string' || typeof v === 'number').join(' ') ||
    'desconocido'
  );
}
