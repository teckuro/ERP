/**
 * Cada publicación cambia el nombre de los archivos del sistema. Una pestaña abierta desde antes
 * pide los antiguos, que ya no existen, y la pantalla elegida no abre.
 */
export function esFallaDeCarga(error: unknown): boolean {
  const mensaje = error instanceof Error ? error.message : '';
  // Chrome y Edge, Firefox y Safari lo dicen distinto.
  return /dynamically imported module|importing a module script failed/i.test(mensaje);
}

/** Compara el archivo de arranque de esta pestaña con el que trae la página ya publicada. */
export function hayVersionNueva(paginaPublicada: string, arranqueActual: string | null): boolean {
  const nombre = arranqueActual?.split('/').pop();
  // Sin un arranque en la respuesta no es el sistema (por ejemplo, el portal de una red wifi).
  if (!nombre || !/main[\w-]*\.js/.test(paginaPublicada)) return false;
  return !paginaPublicada.includes(nombre);
}
