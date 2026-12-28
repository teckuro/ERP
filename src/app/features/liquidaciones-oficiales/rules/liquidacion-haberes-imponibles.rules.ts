import type { LiquidacionConcepto } from '../models/liquidacion-oficial.model';

/** Haberes imponibles de una liquidación guardada, sin rebajarlos a ningún tope. */
export function sumarHaberesImponibles(conceptos: readonly LiquidacionConcepto[]): number {
  return conceptos
    .filter(
      (c) =>
        c.tipo === 'haber' &&
        (c.metadata['imponible'] === true || (c.clasificacion ?? '').startsWith('haber_imponible')),
    )
    .reduce((total, c) => total + c.monto, 0);
}
