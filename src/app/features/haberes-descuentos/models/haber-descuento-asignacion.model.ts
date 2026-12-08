import type { EstadoVigenciaAsignacion } from '../rules/haber-descuento-vigencia.rules';

/**
 * Dominio del mantenedor haberdescuento_persona + join concepto + catalogo_lre.
 * Columnas alineadas a database.types (v11).
 */

export type PeriodicidadHd =
  | 'MENSUAL'
  | 'QUINCENAL'
  | 'OCASIONAL'
  | 'UNICA';

export const PERIODICIDADES_HD: readonly PeriodicidadHd[] = [
  'MENSUAL',
  'QUINCENAL',
  'OCASIONAL',
  'UNICA',
] as const;

/** Opción para selector LRE (sin códigos hardcodeados en UI). */
export interface CatalogoLreOpcion {
  idCatalogoLre: number;
  codigoLre: string;
  nombreLre: string;
  moduloLre: string;
  grupoLre: string | null;
  clasificacionLre: string | null;
}

export interface ConceptoListado {
  idConcepto: number;
  codigo: string;
  nombre: string;
  tipo: string | null;
  naturaleza: string | null;
  imponible: boolean;
  tributable: boolean;
  /** Desde catálogo LRE vinculado al concepto. */
  codigoLre: string | null;
}

/** Fila catálogo / mantenedor `concepto` (todos los tipos). */
export interface ConceptoMantenimientoFila {
  idConcepto: number;
  codigo: string;
  codigoMotor: string | null;
  nombre: string;
  tipo: string | null;
  naturaleza: string | null;
  idCatalogoLre: number | null;
  codigoLre: string | null;
  nombreLre: string | null;
  moduloLre: string | null;
  grupoLre: string | null;
  clasificacionLre: string | null;
  imponible: boolean;
  tributable: boolean;
  afectaAfp: boolean;
  afectaSalud: boolean;
  afectaAfc: boolean;
  afectaSis: boolean;
  afectaLiquido: boolean;
  esSistema: boolean;
  vigente: boolean;
  vigenciaInicio: string | null;
  vigenciaFin: string | null;
  ordenImpresion: number;
  calculoAutomatico: boolean;
  /** CONC-02: el recurrente se prorratea por días trabajados. */
  proporcionalDias: boolean;
  /** CONC-02: forma parte de la base de la semana corrida. */
  afectoSemanaCorrida: boolean;
  /** CONC-02: forma parte de la base del valor de la hora extra. */
  afectoHorasExtra: boolean;
  estrategiaLre: string;
  requiereExportacionLre: boolean;
  observacionNormativaLre: string | null;
}

export interface ConceptoMantenimientoPayload {
  codigo: string;
  codigoMotor: string | null;
  nombre: string;
  tipo: string;
  naturaleza: string | null;
  idCatalogoLre: number | null;
  imponible: boolean;
  tributable: boolean;
  afectaAfp: boolean;
  afectaSalud: boolean;
  afectaAfc: boolean;
  afectaSis: boolean;
  afectaLiquido: boolean;
  vigente: boolean;
  vigenciaInicio: string | null;
  vigenciaFin: string | null;
  ordenImpresion: number;
  calculoAutomatico: boolean;
  proporcionalDias: boolean;
  afectoSemanaCorrida: boolean;
  afectoHorasExtra: boolean;
}

export interface HaberDescuentoAsignacionListado {
  idAsignacion: number;
  idPersona: number;
  idConcepto: number;
  idContrato: number | null;
  codigoConcepto: string;
  nombreConcepto: string;
  tipoConcepto: string | null;
  naturalezaConcepto: string | null;
  codigoLre: string | null;
  esSistemaConcepto: boolean;
  calculoAutomaticoConcepto: boolean;
  imponible: boolean;
  tributable: boolean;
  /** CONC-02: el concepto se prorratea por días trabajados. */
  proporcionalDias?: boolean;
  monto: number | null;
  porcentaje: number | null;
  /** CONC-02: cantidad en UF o UTM cuando tipoValor es UF o UTM. */
  valorMoneda?: number | null;
  /** Valores en BD: FIJO (pesos) | PORCENTAJE (del sueldo base) | UF | UTM */
  tipoValor: string | null;
  tipohaber: string | null;
  periodicidad: string | null;
  vigenciaInicio: string | null;
  vigenciaFin: string | null;
  observacion: string | null;
  estado: boolean;
  estadoVigencia?: EstadoVigenciaAsignacion;
  estadoVigenciaEtiqueta?: string;
}

/** Enriquecido para prevalidacion proceso mensual (9.5B); no calcula liquidaciones. */
export interface HaberDescuentoAsignacionPrevalidacionMensualFila {
  asignacion: HaberDescuentoAsignacionListado;
  estadoVigencia: EstadoVigenciaAsignacion;
  intersectaPeriodo: boolean;
}

export interface HaberDescuentoAsignacionVigencia {
  idAsignacion: number;
  idPersona: number;
  idConcepto: number;
  vigenciaInicio: string | null;
  vigenciaFin: string | null;
  estado: boolean;
}

export interface HaberDescuentoAsignacionCierrePayload {
  vigenciaFin: string | null;
  estado: boolean;
}

/** Moneda del valor: pesos, % del sueldo base, UF o UTM (CONC-02). */
export type HaberDescuentoTipoValor = 'FIJO' | 'PORCENTAJE' | 'UF' | 'UTM';

export const TIPOS_VALOR_HD: readonly { valor: HaberDescuentoTipoValor; etiqueta: string }[] = [
  { valor: 'FIJO', etiqueta: 'Pesos' },
  { valor: 'UF', etiqueta: 'UF' },
  { valor: 'UTM', etiqueta: 'UTM' },
  { valor: 'PORCENTAJE', etiqueta: '% del sueldo base' },
] as const;

/** Tipo de valor guardado (texto libre en filas antiguas) llevado a los cuatro admitidos. */
export function normalizarTipoValorHd(valor: string | null | undefined): HaberDescuentoTipoValor {
  const v = (valor ?? '').trim().toUpperCase();
  return v === 'PORCENTAJE' || v === 'UF' || v === 'UTM' ? v : 'FIJO';
}

/** UF y UTM guardan una cantidad que el motor convierte con el valor del período. */
export function esTipoValorMoneda(tipo: string | null | undefined): tipo is 'UF' | 'UTM' {
  return tipo === 'UF' || tipo === 'UTM';
}

export interface HaberDescuentoAsignacionPayload {
  idPersona: number;
  idConcepto: number;
  idContrato: number | null;
  tipoValor: HaberDescuentoTipoValor;
  monto: number | null;
  porcentaje: number | null;
  /** Cantidad en UF o UTM (solo si tipoValor es UF o UTM). */
  valorMoneda?: number | null;
  tipohaber: string | null;
  periodicidad: PeriodicidadHd | null;
  vigenciaInicio: string | null;
  vigenciaFin: string | null;
  observacion: string | null;
  estado: boolean;
}

export interface ReglaConceptoCalculoFila {
  idReglaConceptoCalculo: number;
  codigoRegla: string;
  baseCalculo: string | null;
  calculoAutomatico: boolean;
  activo: boolean;
}

export interface ContratoResumenPersona {
  idContrato: number;
  etiqueta: string;
}
