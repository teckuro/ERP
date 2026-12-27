import type { LiquidacionAccionUiEstado, LiquidacionAccionUiTipo } from './liquidaciones-acciones-ui.rules';

/** LIQ-PAGO-01: forma de pago de una liquidación (mismo dominio que el CHECK de la base). */
export type LiquidacionFormaPago = 'efectivo' | 'cheque' | 'transferencia';

export const FORMAS_PAGO_LIQUIDACION: readonly { valor: LiquidacionFormaPago; etiqueta: string }[] = [
  { valor: 'transferencia', etiqueta: 'Transferencia' },
  { valor: 'efectivo', etiqueta: 'Efectivo' },
  { valor: 'cheque', etiqueta: 'Cheque' },
];

export function parseFormaPago(raw: unknown): LiquidacionFormaPago | null {
  return FORMAS_PAGO_LIQUIDACION.some((f) => f.valor === raw) ? (raw as LiquidacionFormaPago) : null;
}

export function etiquetaFormaPago(forma: LiquidacionFormaPago | null | undefined): string {
  return FORMAS_PAGO_LIQUIDACION.find((f) => f.valor === forma)?.etiqueta ?? '—';
}

export interface DatosPagoLiquidacion {
  formaPago: LiquidacionFormaPago | null;
  /** Fecha ISO `aaaa-mm-dd`. */
  fechaPago: string | null;
}

export interface ErroresDatosPago {
  formaPago?: string;
  fechaPago?: string;
}

const FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Valida forma y fecha antes de llamar a la RPC, que repite la misma validación.
 * `hoyIso` llega como parámetro para que la regla no dependa del reloj.
 */
export function validarDatosPago(datos: DatosPagoLiquidacion, hoyIso: string): ErroresDatosPago {
  const errores: ErroresDatosPago = {};
  if (!datos.formaPago) {
    errores.formaPago = 'Seleccione la forma de pago.';
  }
  if (!datos.fechaPago || !FECHA_ISO.test(datos.fechaPago)) {
    errores.fechaPago = 'Indique la fecha de pago.';
  } else if (datos.fechaPago > hoyIso) {
    errores.fechaPago = 'La fecha de pago no puede ser posterior a hoy.';
  }
  return errores;
}

export function datosPagoSonValidos(errores: ErroresDatosPago): boolean {
  return !errores.formaPago && !errores.fechaPago;
}

/** Respuesta de `actualizar_estado_revision_liquidaciones_lote`. */
export interface ResultadoLoteRevision {
  aceptadas: number[];
  rechazadas: { id: number; motivo: string }[];
}

export function parseResultadoLoteRevision(raw: unknown): ResultadoLoteRevision {
  const obj = raw != null && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
  const aceptadas = Array.isArray(obj['aceptadas'])
    ? obj['aceptadas'].map(Number).filter((id) => Number.isFinite(id))
    : [];
  const rechazadas = Array.isArray(obj['rechazadas'])
    ? obj['rechazadas'].flatMap((item) => {
        if (item == null || typeof item !== 'object') return [];
        const r = item as Record<string, unknown>;
        const id = Number(r['id']);
        if (!Number.isFinite(id)) return [];
        const motivo = typeof r['motivo'] === 'string' && r['motivo'].trim()
          ? r['motivo']
          : 'No se pudo actualizar esta liquidación.';
        return [{ id, motivo }];
      })
    : [];
  return { aceptadas, rechazadas };
}

/** Acciones que se pueden aplicar en lote desde la grilla. */
export type LiquidacionAccionLote = Extract<LiquidacionAccionUiTipo, 'autorizar' | 'registrar_pago'>;

/** Estado al que lleva cada acción de lote (mismas transiciones que la RPC). */
export const ESTADO_DESTINO_ACCION_LOTE: Readonly<Record<LiquidacionAccionLote, LiquidacionAccionUiEstado>> = {
  autorizar: 'autorizada',
  registrar_pago: 'pago_registrado',
};
