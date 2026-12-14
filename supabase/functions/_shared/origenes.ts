/**
 * SEC-05/SEC-06: qué orígenes pueden llamar a las Edge Functions.
 * Lógica pura (sin Deno), con pruebas en `origenes.test.mjs`.
 */

export interface ConfigOrigenes {
  /** `ERP_ALLOWED_ORIGIN`: uno o varios orígenes separados por coma. */
  lista: string | undefined;
  /** `ERP_AMBIENTE`: solo `dev` habilita localhost, `*` y comodines. */
  ambiente: string | undefined;
}

function esOrigenLocal(origen: string): boolean {
  try {
    const { hostname } = new URL(origen);
    return (
      hostname === 'localhost' ||
      hostname.endsWith('.localhost') ||
      hostname === '127.0.0.1' ||
      hostname === '[::1]'
    );
  } catch {
    return false;
  }
}

/** El comodín cubre solo letras, números y guiones: nunca un punto ni otro dominio. */
function coincideComodin(origen: string, patron: string): boolean {
  const partes = patron.split('*').map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(`^${partes.join('[a-z0-9-]+')}$`, 'i').test(origen);
}

/**
 * Fuera de `dev` solo vale la coincidencia exacta, y nunca localhost aunque esté en la lista.
 * Sin lista configurada, fuera de `dev` se rechaza todo.
 */
export function origenPermitido(origen: string | null, config: ConfigOrigenes): boolean {
  if (!origen) return false;
  const esDev = config.ambiente?.trim().toLowerCase() === 'dev';
  const lista = (config.lista ?? '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  if (!esDev) return !esOrigenLocal(origen) && lista.includes(origen);
  if (lista.length === 0 || lista.includes('*')) return true;
  return lista.some((o) => (o.includes('*') ? coincideComodin(origen, o) : o === origen));
}
