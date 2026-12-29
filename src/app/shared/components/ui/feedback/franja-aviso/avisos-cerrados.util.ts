/** Avisos que la persona cerró en esta sesión. Solo ids internos: nunca nombres ni montos. */
const CLAVE = 'angular-erp-avisos-cerrados';

/** Respaldo si el almacenamiento falla (modo privado). */
let enMemoria: ReadonlySet<string> = new Set();

export function avisosCerrados(): ReadonlySet<string> {
  try {
    const leido: unknown = JSON.parse(sessionStorage.getItem(CLAVE) ?? '[]');
    const guardados = Array.isArray(leido) ? leido.filter((c) => typeof c === 'string') : [];
    return new Set([...enMemoria, ...guardados]);
  } catch {
    return enMemoria;
  }
}

export function cerrarAvisos(claves: readonly string[]): ReadonlySet<string> {
  const cerrados = new Set([...avisosCerrados(), ...claves]);
  try {
    sessionStorage.setItem(CLAVE, JSON.stringify([...cerrados]));
  } catch {
    enMemoria = cerrados;
  }
  return cerrados;
}
