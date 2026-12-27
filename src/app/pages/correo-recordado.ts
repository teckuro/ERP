/** Correo que la persona pidió recordar en este equipo. Nunca se guarda otro dato. */
const CLAVE = 'erp-correo-recordado';

export function leerCorreoRecordado(): string {
  try {
    return localStorage.getItem(CLAVE) ?? '';
  } catch {
    return '';
  }
}

/** Vacío lo borra. */
export function recordarCorreo(correo: string): void {
  try {
    if (correo) localStorage.setItem(CLAVE, correo);
    else localStorage.removeItem(CLAVE);
  } catch {
    // Sin almacenamiento (modo privado) se ingresa igual, solo que sin recordar.
  }
}
