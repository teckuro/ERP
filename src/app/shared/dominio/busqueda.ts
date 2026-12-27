/** Sin tildes, en minúscula y con los espacios en orden: para buscar y comparar nombres. */
export function normalizarTexto(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Texto por el que se busca una fila; el RUT se encuentra con o sin puntos y guion. */
export function textoBusqueda(
  partes: readonly (string | null | undefined)[],
  rut?: string | null,
): string {
  return normalizarTexto([...partes, rut, rut?.replace(/[^0-9kK]/g, '')].filter(Boolean).join(' '));
}

/** Filtro de las grillas: la fila calza si contiene todas las palabras escritas. */
export function contieneBusqueda(fila: { busqueda: string }, valor: unknown): boolean {
  return (
    typeof valor !== 'string' ||
    normalizarTexto(valor)
      .split(' ')
      // «11.111.111-1» se busca también sin puntos ni guion.
      .every((palabra) =>
        fila.busqueda.includes(
          /^[\d.-]+[\dk]$/.test(palabra) ? palabra.replace(/[.-]/g, '') : palabra,
        ),
      )
  );
}
