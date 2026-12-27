/**
 * Lo que la sesión anota en el navegador. Ninguna marca lleva datos personales.
 * Si el almacenamiento falla (modo privado), la aplicación sigue sin ellas.
 */

const CLAVE_FALLOS = 'angular-erp-login-fail';
const CLAVE_CIERRE = 'angular-erp-cierre';
const ESPERA_BLOQUEO_MS = 45_000;

export const MAXIMO_INTENTOS = 5;

interface EstadoFallos {
  readonly failures: number;
  readonly lockedUntil: number | null;
}

/** SEC-06: anti-abuso UX (la capa real es Auth rate limit en Dashboard). */
export function leerFallos(): EstadoFallos {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(CLAVE_FALLOS) ?? '{}') as {
      failures?: unknown;
      lockedUntil?: unknown;
    };
    const { failures, lockedUntil } = parsed;
    return {
      failures: typeof failures === 'number' && failures > 0 ? failures : 0,
      lockedUntil: typeof lockedUntil === 'number' && lockedUntil > Date.now() ? lockedUntil : null,
    };
  } catch {
    return { failures: 0, lockedUntil: null };
  }
}

export function anotarFallo(): void {
  const { failures, lockedUntil } = leerFallos();
  const total = failures + 1;
  const estado: EstadoFallos =
    total >= MAXIMO_INTENTOS
      ? { failures: 0, lockedUntil: Date.now() + ESPERA_BLOQUEO_MS }
      : { failures: total, lockedUntil };
  escribir(() => sessionStorage.setItem(CLAVE_FALLOS, JSON.stringify(estado)));
}

export function borrarFallos(): void {
  escribir(() => sessionStorage.removeItem(CLAVE_FALLOS));
}

/** Avisa a las otras pestañas que la persona cerró la sesión: no es que haya vencido. */
export function anotarCierre(): void {
  escribir(() => localStorage.setItem(CLAVE_CIERRE, String(Date.now())));
}

export function borrarCierre(): void {
  escribir(() => localStorage.removeItem(CLAVE_CIERRE));
}

/** Solo cuenta un cierre posterior al inicio de la sesión de esta pestaña. */
export function huboCierreDesde(inicio: number): boolean {
  try {
    return Number(localStorage.getItem(CLAVE_CIERRE) ?? 0) >= inicio;
  } catch {
    return false;
  }
}

function escribir(accion: () => void): void {
  try {
    accion();
  } catch {
    // Sin almacenamiento.
  }
}
