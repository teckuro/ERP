/** El texto de un contrato como se lee en papel: numeración, párrafos y listas. */

const ORDINALES = [
  'Primero',
  'Segundo',
  'Tercero',
  'Cuarto',
  'Quinto',
  'Sexto',
  'Séptimo',
  'Octavo',
  'Noveno',
];
const DECENAS = ['', 'Décimo', 'Vigésimo', 'Trigésimo', 'Cuadragésimo'];

/** «Primero», «Décimo primero». La plantilla admite hasta 40 cláusulas. */
export function ordinal(numero: number): string {
  const unidad = ORDINALES[(numero % 10) - 1] ?? '';
  const decena = DECENAS[Math.floor(numero / 10)] ?? '';
  return decena && unidad ? `${decena} ${unidad.toLowerCase()}` : decena || unidad;
}

/** Una fecha o un RUT no se parte en el guion al llegar al borde de la línea. */
export const sinCortar = (texto: string): string => texto.replace(/(?<=\d)-(?=[\dkK])/g, '-\u2060');

/** `a)`, `ii)`, `3.`, `3)` o un guion al comienzo de la línea. */
export const INICIO_LISTA = /^\s*((?:[a-zñ]|[ivx]{2,4}|\d{1,2})\)|\d{1,2}\.|[-•–])\s+/i;

export interface LineaTexto<T> {
  /** Lo que va al margen en una lista, o `''` si es un párrafo. */
  vineta: string;
  partes: T[];
}

/** Separa los trozos en párrafos y puntos de lista. Un dato con varias líneas también se separa. */
export function lineasTexto<T extends { t: string | null }>(partes: readonly T[]): LineaTexto<T>[] {
  const lineas: T[][] = [[]];
  for (const parte of partes) {
    (parte.t ?? '').split(/\r?\n/).forEach((t, i) => {
      if (i > 0) lineas.push([]);
      if (parte.t === null) lineas.at(-1)?.push(parte);
      else if (t) lineas.at(-1)?.push({ ...parte, t });
    });
  }
  return lineas
    .filter((linea) => linea.some(({ t }) => t === null || t.trim()))
    .map(([primera, ...resto]) => {
      const inicio = INICIO_LISTA.exec(primera.t ?? '');
      if (!inicio || primera.t === null) return { vineta: '', partes: [primera, ...resto] };
      const t = primera.t.slice(inicio[0].length);
      return { vineta: inicio[1], partes: t ? [{ ...primera, t }, ...resto] : resto };
    });
}

/** El punto o la coma que cierra un dato que se puede pulsar queda fuera de la marca. */
export function apartarPuntuacion<T extends { t: string | null; campo?: unknown }>(
  partes: readonly T[],
): (T | { t: string })[] {
  return partes.flatMap<T | { t: string }>((parte) => {
    const corte = parte.campo ? /^(.*[^.,;\s])([.,;]+)$/su.exec(parte.t ?? '') : null;
    return corte ? [{ ...parte, t: corte[1] }, { t: corte[2] }] : [parte];
  });
}
