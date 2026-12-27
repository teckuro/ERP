/** Lugar de una persona en el listado, para pasar a la de al lado sin cerrar la ficha. */
export interface VecinosFicha {
  /** «3 de 49»: el orden es el del listado, con sus filtros. */
  posicion: number;
  total: number;
  anterior: number | null;
  siguiente: number | null;
}

/** `null` si la persona no está en el resultado del listado: no hay a quién seguir. */
export function vecinosDe(
  filas: readonly { id: number }[],
  idPersona: number | null,
): VecinosFicha | null {
  const indice = filas.findIndex(({ id }) => id === idPersona);
  return indice < 0
    ? null
    : {
        posicion: indice + 1,
        total: filas.length,
        anterior: filas[indice - 1]?.id ?? null,
        siguiente: filas[indice + 1]?.id ?? null,
      };
}
