import type { LiquidacionConcepto } from '../models/liquidacion-oficial.model';

export function esAporteReferenciaEmpleador(concepto: LiquidacionConcepto): boolean {
  return concepto.tipo === 'cotizacion' || concepto.clasificacion === 'aporte_referencia';
}
