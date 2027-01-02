/**
 * De la fecha en el calendario a su columna. Dos hilos doblan a distinta altura, `alto` y `bajo`,
 * para no cruzarse.
 */
export function trazoHilo(x: number, riel: number, dobla: 'alto' | 'bajo', alto: number): string {
  const y = (parte: number) => Math.round(alto * parte * 10) / 10;
  return dobla === 'alto'
    ? `M${x} 0C${x} ${y(0.45)} ${riel} ${y(0.15)} ${riel} ${y(0.6)}L${riel} ${alto}`
    : `M${x} 0L${x} ${y(0.4)}C${x} ${y(0.85)} ${riel} ${y(0.55)} ${riel} ${alto}`;
}

/** Lo vencido viene de antes: entra por el borde izquierdo. */
export const trazoAtraso = (riel: number, alto: number): string =>
  `M0 2C${riel - 10} 2 ${riel} 10 ${riel} ${alto}`;
