import type { LiquidacionTrabajador } from '../models/liquidacion-oficial.model';
import { estadoInicialLiquidacionUi } from './liquidaciones-acciones-ui.rules';

/** El mismo sueldo, ya pagado con una versión anterior de las liquidaciones. */
export interface PagoAnterior {
  version: number;
  /** Fecha ISO o vacío. */
  fecha: string;
  monto: number;
}

export interface VersionLiquidada {
  version: number;
  trabajadores: readonly LiquidacionTrabajador[];
}

export function liquidacionPagada(liquidacion: LiquidacionTrabajador): boolean {
  return (
    !!liquidacion.fechaPago ||
    ['pago_registrado', 'documento_enviado'].includes(estadoInicialLiquidacionUi(liquidacion))
  );
}

/** Persona y contrato: con dos contratos en el mes son dos sueldos. */
const claveSueldo = ({ idPersona, idContrato }: LiquidacionTrabajador): string =>
  `${idPersona}|${idContrato ?? ''}`;

/**
 * Al reabrir una nómina pagada, la versión nueva nace completa y sin pago. Cruza cada
 * liquidación sin pagar con la última versión anterior que sí se pagó.
 */
export function cruzarPagosAnteriores(
  trabajadores: readonly LiquidacionTrabajador[],
  anteriores: readonly VersionLiquidada[],
): Map<number, PagoAnterior> {
  const pagos = new Map<string, PagoAnterior>();
  for (const { version, trabajadores: previos } of [...anteriores].sort(
    (a, b) => a.version - b.version,
  )) {
    for (const previo of previos) {
      if (previo.idPersona == null || !liquidacionPagada(previo)) continue;
      pagos.set(claveSueldo(previo), {
        version,
        fecha: previo.fechaPago ?? '',
        monto: previo.liquidoPagar,
      });
    }
  }
  const cruce = new Map<number, PagoAnterior>();
  for (const liquidacion of trabajadores) {
    const pago = liquidacionPagada(liquidacion) ? null : pagos.get(claveSueldo(liquidacion));
    if (pago) cruce.set(liquidacion.idLiquidacionTrabajador, pago);
  }
  return cruce;
}
