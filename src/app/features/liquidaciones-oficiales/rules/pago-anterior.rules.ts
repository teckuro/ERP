import type { LiquidacionTrabajador } from '../models/liquidacion-oficial.model';
import { estadoInicialLiquidacionUi } from './liquidaciones-acciones-ui.rules';

/** Lo que se necesita de una liquidación para saber si su sueldo está pagado. */
export type SueldoLiquidado = Pick<
  LiquidacionTrabajador,
  | 'idLiquidacionTrabajador'
  | 'idPersona'
  | 'idContrato'
  | 'liquidoPagar'
  | 'estado'
  | 'estadoRevision'
  | 'fechaPago'
  | 'metadata'
>;

/** El mismo sueldo, ya pagado con una versión anterior de las liquidaciones. */
export interface PagoAnterior {
  version: number;
  /** Fecha ISO o vacío. */
  fecha: string;
  monto: number;
}

export interface VersionLiquidada {
  version: number;
  trabajadores: readonly SueldoLiquidado[];
}

export function liquidacionPagada(liquidacion: SueldoLiquidado): boolean {
  return (
    !!liquidacion.fechaPago ||
    ['pago_registrado', 'documento_enviado'].includes(estadoInicialLiquidacionUi(liquidacion))
  );
}

/** Lo que falta pagar. Una versión anterior pagada salda el sueldo si no quedó diferencia. */
export function saldoSueldo(
  liquidacion: SueldoLiquidado,
  pagoAnterior: PagoAnterior | null,
): { porPagar: number; saldada: boolean } {
  if (liquidacionPagada(liquidacion)) return { porPagar: 0, saldada: true };
  const porPagar = Math.max(0, liquidacion.liquidoPagar - (pagoAnterior?.monto ?? 0));
  return { porPagar, saldada: !!pagoAnterior && porPagar === 0 };
}

/** Persona y contrato: con dos contratos en el mes son dos sueldos. */
const claveSueldo = ({ idPersona, idContrato }: SueldoLiquidado): string =>
  `${idPersona}|${idContrato ?? ''}`;

/**
 * Al reabrir una nómina pagada, la versión nueva nace completa y sin pago. Cruza cada
 * liquidación sin pagar con la última versión anterior que sí se pagó.
 */
export function cruzarPagosAnteriores(
  trabajadores: readonly SueldoLiquidado[],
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
