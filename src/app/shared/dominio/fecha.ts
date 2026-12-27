/** Fecha sin hora (`aaaa-mm-dd`): se lee tal cual, sin pasar por la zona horaria. */
const FECHA_ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function dosDigitos(valor: number): string {
  return String(valor).padStart(2, '0');
}

function aFecha(valor: string | Date): Date | null {
  const fecha = valor instanceof Date ? valor : new Date(valor);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
}

/**
 * Formato estándar de fechas en pantalla: `dd-mm-aaaa`. Ausente o inválida: `—`.
 * Una fecha `aaaa-mm-dd` se muestra tal cual (sin correr un día por la zona horaria);
 * un instante (`timestamptz`) se muestra en la hora local.
 * No usar en archivos de exportación (Previred, LRE).
 */
export function formatearFecha(valor: string | Date | null | undefined): string {
  if (valor == null || valor === '') return '—';
  if (typeof valor === 'string') {
    const soloFecha = FECHA_ISO_RE.exec(valor.trim());
    if (soloFecha) return `${soloFecha[3]}-${soloFecha[2]}-${soloFecha[1]}`;
  }
  const fecha = aFecha(valor);
  if (!fecha) return '—';
  return `${dosDigitos(fecha.getDate())}-${dosDigitos(fecha.getMonth() + 1)}-${fecha.getFullYear()}`;
}

/** Igual que `formatearFecha` con la hora local: `dd-mm-aaaa hh:mm`. */
export function formatearFechaHora(valor: string | Date | null | undefined): string {
  if (valor == null || valor === '') return '—';
  if (typeof valor === 'string' && FECHA_ISO_RE.test(valor.trim())) return formatearFecha(valor);
  const fecha = aFecha(valor);
  if (!fecha) return '—';
  return `${formatearFecha(fecha)} ${dosDigitos(fecha.getHours())}:${dosDigitos(fecha.getMinutes())}`;
}

/** Día local `aaaa-mm-dd`: de noche, `toISOString` ya daría el día siguiente. */
export function fechaLocalIso(fecha: Date): string {
  return `${fecha.getFullYear()}-${dosDigitos(fecha.getMonth() + 1)}-${dosDigitos(fecha.getDate())}`;
}
