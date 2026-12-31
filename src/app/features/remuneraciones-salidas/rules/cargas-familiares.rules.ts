/** Tramo y tipos de carga de la ficha: `persona.cargas` es el total e incluye los otros dos. */
export interface CargasFicha {
  /** Letra del tramo de asignación familiar. */
  tramoAsignacionFamiliar: string | null;
  cargasMaternales?: number;
  cargasInvalidas?: number;
}

export interface CargasPorTipo {
  simples: number;
  maternales: number;
  invalidas: number;
}

const entero = (valor: number | null | undefined): number =>
  Math.max(0, Math.trunc(Number(valor ?? 0)) || 0);

/** Reparte el total entre los tres tipos que piden Previred (19 a 21) y el Libro (1111 a 1113). */
export function repartirCargas(
  total: number | null | undefined,
  tipos: Pick<CargasFicha, 'cargasMaternales' | 'cargasInvalidas'> | null | undefined,
): CargasPorTipo {
  const cargas = entero(total);
  const invalidas = Math.min(entero(tipos?.cargasInvalidas), cargas);
  const maternales = Math.min(entero(tipos?.cargasMaternales), cargas - invalidas);
  return { simples: cargas - invalidas - maternales, maternales, invalidas };
}

/** Cuántas veces se paga el valor del tramo: la carga inválida vale doble. */
export function cargasPagadas(
  total: number | null | undefined,
  invalidas: number | null | undefined,
): number {
  const cargas = entero(total);
  return cargas + Math.min(entero(invalidas), cargas);
}
