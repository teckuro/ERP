export type IdReporte =
  'costo-departamento' | 'remuneraciones' | 'cambios' | 'vacaciones' | 'ausencias';

export interface ReporteCatalogo {
  id: IdReporte;
  nombre: string;
  descripcion: string;
  /** `true`: se mira por mes; si no, es una foto a la fecha. */
  mensual: boolean;
}

/** Liquidación oficial guardada de una persona en una nómina. */
export interface LiquidacionReporte {
  /** Versión de liquidaciones (una por nómina) a la que pertenece. */
  idLiquidacionPeriodo: number;
  idLiquidacionTrabajador: number;
  idPersona: number | null;
  nombre: string;
  centroCosto: string | null;
  haberes: number;
  descuentos: number;
  liquido: number;
  aportes: number;
  /** `false`: no trae ningún aporte de la empresa. */
  conAportes?: boolean;
}

export interface LiquidacionesMes {
  filas: LiquidacionReporte[];
  /** Hay una nómina legal liquidada sin aportes de la empresa. */
  sinAportes: boolean;
}

/** Lo de una persona en el mes, sumando sus nóminas. */
export interface RemuneracionPersona {
  clave: string;
  idPersona: number | null;
  nombre: string;
  /** Centro de costo. */
  area: string;
  haberes: number;
  descuentos: number;
  aportes: number;
  liquido: number;
}

/** Fila de cualquier reporte: cada uno llena solo sus columnas. */
export interface FilaReporte {
  id: string;
  nombre: string;
  area?: string;
  idPersona?: number | null;
  trabajadores?: number;
  haberes?: number;
  descuentos?: number;
  aportes?: number;
  costo?: number;
  promedio?: number;
  liquido?: number;
  /** `null`: no estaba el mes anterior. */
  anterior?: number | null;
  /** `null`: sin liquidación este mes. */
  actual?: number | null;
  variacion?: number | null;
  diferencia?: number;
  dias?: number;
  corridos?: number;
  /** `null`: no se puede valorizar. */
  valor?: number | null;
  motivo?: string;
  desde?: string;
  hasta?: string;
  /** Falta el saldo de partida: la fila queda fuera de los totales. */
  sinSaldo?: boolean;
}

/** Área de quien no tiene centro de costo. */
export const SIN_CENTRO_DE_COSTO = 'Sin centro de costo';
