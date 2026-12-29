/**
 * Compara lo que recibe un trabajador en dos nóminas, concepto por concepto.
 *
 * Solo usa lo que quedó guardado en ambos cálculos. El motivo de cada cambio se deduce de esos
 * mismos datos; si no alcanza para saberlo, se dice que no está registrado y no se supone nada.
 */

import type {
  LiquidacionCalculada,
  LineaLiquidacionCalculada,
} from '../models/proceso-mensual.model';

export type TipoConceptoComparado = 'haber' | 'descuento';

interface ConceptoMes {
  codigo: string;
  nombre: string;
  tipo: TipoConceptoComparado;
  monto: number;
  origen: string;
}

export interface CambioConcepto {
  codigo: string;
  nombre: string;
  tipo: TipoConceptoComparado;
  /** `null`: el concepto no estaba ese mes. */
  anterior: number | null;
  actual: number | null;
  /** Cuánto sube o baja el líquido por este concepto. */
  efecto: number;
  motivo: MotivoCambio;
}

export type MotivoCambio =
  | { tipo: 'sin-cambio' }
  | { tipo: 'sin-registro' }
  | { tipo: 'porcentaje'; tasa: number; variacionBase: number }
  | { tipo: 'tasa'; anterior: number; actual: number }
  | { tipo: 'impuesto'; variacionBase: number }
  | { tipo: 'gratificacion' }
  | { tipo: 'movimiento-nuevo' }
  | { tipo: 'movimiento-monto' }
  | { tipo: 'movimiento-ausente' }
  | { tipo: 'recurrente-nuevo' }
  | { tipo: 'recurrente-ausente' };

export interface ComparacionLiquidacion {
  liquidoAnterior: number;
  liquidoActual: number;
  diferencia: number;
  conceptos: CambioConcepto[];
}

const NOMBRES: Readonly<Record<string, string>> = {
  SUELDO_BASE: 'Sueldo base',
  GRATIFICACION_ART_50: 'Gratificación legal',
  SEMANA_CORRIDA: 'Semana corrida',
  ASIGNACION_FAMILIAR: 'Asignación familiar',
  AFP: 'AFP',
  SALUD: 'Salud',
  AFC: 'Seguro de cesantía',
  IMPUESTO_UNICO: 'Impuesto único',
};

/** Se calculan a partir de otros montos: cambian como consecuencia, no como causa. */
const DERIVADOS: ReadonlySet<string> = new Set([
  'GRATIFICACION_ART_50',
  'SEMANA_CORRIDA',
  'AFP',
  'SALUD',
  'AFC',
  'TRABAJO_PESADO',
  'IMPUESTO_UNICO',
]);

const ORIGENES_MOVIMIENTO: ReadonlySet<string> = new Set(['movimiento_nomina', 'entrada_mensual']);
const ORIGENES_RECURRENTE: ReadonlySet<string> = new Set([
  'haber_recurrente',
  'descuento_recurrente',
]);

/** Diferencia de tasa que se atribuye al redondeo a pesos (0,05 puntos). */
const TOLERANCIA_TASA = 0.0005;
const TASA_SALUD_LEGAL = 0.07;

/** El motor guarda algunos nombres sin tildes; aquí van como se escriben. */
export function nombreConceptoCalculo(codigo: string, descripcion: string): string {
  return NOMBRES[codigo] ?? descripcion;
}

export function compararLiquidaciones(
  anterior: LiquidacionCalculada,
  actual: LiquidacionCalculada,
): ComparacionLiquidacion {
  const antes = conceptosPorClave(anterior);
  const ahora = conceptosPorClave(actual);
  const claves = new Set([...ahora.keys(), ...antes.keys()]);
  const conceptos = [...claves].map((clave) => {
    const a = antes.get(clave) ?? null;
    const b = ahora.get(clave) ?? null;
    const concepto = (b ?? a)!;
    const variacion = (b?.monto ?? 0) - (a?.monto ?? 0);
    return {
      codigo: concepto.codigo,
      nombre: concepto.nombre,
      tipo: concepto.tipo,
      anterior: a?.monto ?? null,
      actual: b?.monto ?? null,
      efecto: variacion === 0 ? 0 : concepto.tipo === 'haber' ? variacion : -variacion,
      motivo: resolverMotivo(a, b, anterior, actual),
    };
  });
  return {
    liquidoAnterior: anterior.liquidoAPago,
    liquidoActual: actual.liquidoAPago,
    diferencia: actual.liquidoAPago - anterior.liquidoAPago,
    conceptos,
  };
}

/** Hasta dos conceptos que explican la mayor parte del cambio, del más grande al más chico. */
export function causasPrincipales(comparacion: ComparacionLiquidacion): CambioConcepto[] {
  const signo = Math.sign(comparacion.diferencia);
  if (signo === 0) return [];
  const [primera, segunda] = comparacion.conceptos
    .filter((c) => Math.sign(c.efecto) === signo && (!DERIVADOS.has(c.codigo) || esAltaOBaja(c)))
    .sort((a, b) => Math.abs(b.efecto) - Math.abs(a.efecto));
  if (!primera) return [];
  const pesa = segunda && Math.abs(segunda.efecto) > Math.abs(primera.efecto) * 0.25;
  return pesa ? [primera, segunda] : [primera];
}

/** Variación del líquido como fracción del mes anterior; `null` si no había líquido. */
export function variacionRelativa(anterior: number, actual: number): number | null {
  return anterior > 0 ? (actual - anterior) / anterior : null;
}

function esAltaOBaja(concepto: CambioConcepto): boolean {
  return concepto.anterior === null || concepto.actual === null;
}

function conceptosPorClave(liquidacion: LiquidacionCalculada): Map<string, ConceptoMes> {
  const conceptos = new Map<string, ConceptoMes>();
  const sumar = (lineas: readonly LineaLiquidacionCalculada[], tipo: TipoConceptoComparado) => {
    for (const linea of lineas) {
      const nombre = nombreConceptoCalculo(linea.codigo, linea.descripcion);
      const clave = `${tipo}:${linea.codigo}`;
      const previo = conceptos.get(clave);
      if (previo) previo.monto += linea.monto;
      else {
        conceptos.set(clave, {
          codigo: linea.codigo,
          nombre,
          tipo,
          monto: linea.monto,
          origen: linea.origen,
        });
      }
    }
  };
  sumar(liquidacion.haberesImponibles, 'haber');
  sumar(liquidacion.haberesNoImponibles, 'haber');
  sumar(liquidacion.descuentosLegales, 'descuento');
  sumar(liquidacion.descuentosVoluntarios, 'descuento');
  return conceptos;
}

function resolverMotivo(
  a: ConceptoMes | null,
  b: ConceptoMes | null,
  anterior: LiquidacionCalculada,
  actual: LiquidacionCalculada,
): MotivoCambio {
  if (a && b && a.monto === b.monto) return { tipo: 'sin-cambio' };
  const codigo = (b ?? a)!.codigo;
  if (a && b) {
    if (codigo === 'AFP' || codigo === 'AFC' || codigo === 'SALUD') {
      return motivoCotizacion(codigo, a.monto, b.monto, anterior, actual);
    }
    if (codigo === 'IMPUESTO_UNICO') {
      const variacionBase = actual.baseTributable - anterior.baseTributable;
      const mismoSentido = Math.sign(variacionBase) === Math.sign(b.monto - a.monto);
      return mismoSentido ? { tipo: 'impuesto', variacionBase } : { tipo: 'sin-registro' };
    }
    if (codigo === 'GRATIFICACION_ART_50') return { tipo: 'gratificacion' };
  }
  if (b && ORIGENES_MOVIMIENTO.has(b.origen)) {
    return { tipo: a ? 'movimiento-monto' : 'movimiento-nuevo' };
  }
  if (!b && a && ORIGENES_MOVIMIENTO.has(a.origen)) return { tipo: 'movimiento-ausente' };
  if (!a && b && ORIGENES_RECURRENTE.has(b.origen)) return { tipo: 'recurrente-nuevo' };
  if (!b && a && ORIGENES_RECURRENTE.has(a.origen)) return { tipo: 'recurrente-ausente' };
  return { tipo: 'sin-registro' };
}

/** Las cotizaciones son un porcentaje de lo imponible: o cambió la base, o cambió la tasa. */
function motivoCotizacion(
  codigo: string,
  montoAnterior: number,
  montoActual: number,
  anterior: LiquidacionCalculada,
  actual: LiquidacionCalculada,
): MotivoCambio {
  const baseAnterior = anterior.baseImponiblePrevisional;
  const baseActual = actual.baseImponiblePrevisional;
  if (baseAnterior <= 0 || baseActual <= 0) return { tipo: 'sin-registro' };
  const tasaAnterior = montoAnterior / baseAnterior;
  const tasaActual = montoActual / baseActual;
  // Un plan de isapre no es un porcentaje de lo imponible.
  const esPlan = (tasa: number) => Math.abs(tasa - TASA_SALUD_LEGAL) > TOLERANCIA_TASA;
  if (codigo === 'SALUD' && (esPlan(tasaAnterior) || esPlan(tasaActual))) {
    return { tipo: 'sin-registro' };
  }
  if (Math.abs(tasaActual - tasaAnterior) > TOLERANCIA_TASA) {
    return { tipo: 'tasa', anterior: tasaAnterior, actual: tasaActual };
  }
  return { tipo: 'porcentaje', tasa: tasaActual, variacionBase: baseActual - baseAnterior };
}
