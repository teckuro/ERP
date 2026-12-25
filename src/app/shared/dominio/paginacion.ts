/** Máximo de filas que Supabase devuelve por consulta. */
export const FILAS_POR_PAGINA = 1000;

/**
 * Lee todas las filas de una consulta, página por página. La consulta debe ordenar por una
 * columna única para que las páginas no se crucen.
 */
export async function leerTodasLasFilas<T, E>(
  pagina: (desde: number, hasta: number) => PromiseLike<{ data: T[] | null; error: E | null }>,
): Promise<{ data: T[]; error: E | null }> {
  const filas: T[] = [];
  for (let desde = 0; ; desde += FILAS_POR_PAGINA) {
    const { data, error } = await pagina(desde, desde + FILAS_POR_PAGINA - 1);
    if (error) return { data: [], error };
    filas.push(...(data ?? []));
    if ((data?.length ?? 0) < FILAS_POR_PAGINA) return { data: filas, error: null };
  }
}
