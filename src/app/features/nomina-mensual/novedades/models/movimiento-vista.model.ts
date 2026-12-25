import type {
  HaberDescuentoAsignacionListado,
  HaberDescuentoTipoValor,
  PeriodicidadHd,
} from '../../../haberes-descuentos/models/haber-descuento-asignacion.model';
import type { CodigoMotivoAusencia } from './motivo-ausencia.model';
import type { NovedadMensual } from './novedad-mensual.model';

/** Pestañas de Movimientos. */
export type VistaMovimientos = 'trabajador' | 'mes' | 'repiten' | 'ausencias';

/** De dónde viene el movimiento: registro del mes, asignación que se repite o ausencia. */
export type TipoMovimientoVista = 'mes' | 'repite' | 'ausencia';

export type EstadoMovimientoVista = 'autorizar' | 'listo' | 'anulado';

/** Persona a quien se le pueden registrar movimientos. */
export interface PersonaMovimientos {
  idPersona: number;
  nombre: string;
  rut: string;
  cargo: string;
  departamento: string;
  contrato: string;
  /** Sueldo base en pesos; `null` si está pactado en otra moneda. */
  sueldoBase: number | null;
  fichaIncompleta: boolean;
}

/** Un movimiento de una persona, venga de donde venga. */
export interface MovimientoVista {
  /** `mes-12`, `repite-3`: única entre los tres tipos. */
  clave: string;
  tipo: TipoMovimientoVista;
  idPersona: number;
  persona: string;
  departamento: string;
  /** Concepto o motivo de la ausencia. */
  nombre: string;
  /** Horas, duración o fechas, según el tipo. */
  detalle: string;
  descuenta: boolean;
  /** En pesos y sin signo; `null` si no se puede saber antes del cálculo. */
  monto: number | null;
  montoTexto: string;
  /** Días de ausencia dentro del período. */
  dias: number | null;
  /** Qué hace la ausencia con el sueldo. */
  efecto: string;
  estado: EstadoMovimientoVista;
  estadoTexto: string;
  /** Por qué falta autorizar, si se sabe. */
  motivo: string;
  busqueda: string;
  novedad: NovedadMensual | null;
  asignacion: HaberDescuentoAsignacionListado | null;
}

export type EstadoTrabajadorMovimientos = 'autorizar' | 'incompleta' | 'listo' | 'sin';

export interface TrabajadorMovimientosFila extends PersonaMovimientos {
  movimientos: string;
  diasAusencia: number;
  suma: number;
  descuenta: number;
  estado: EstadoTrabajadorMovimientos;
  estadoTexto: string;
  /** Lo pendiente primero. */
  ordenEstado: number;
  busqueda: string;
}

/** Valores del período para llevar a pesos lo pactado en UF o UTM. */
export interface ValoresPeriodoMovimientos {
  uf: number | null;
  utm: number | null;
}

export type UnidadMovimiento = '' | 'horas' | 'dias' | 'porcentaje' | 'pesos';

/** Formulario único de registro: del mes, se repite o ausencia. */
export interface FormularioMovimiento {
  tipo: TipoMovimientoVista;
  personas: number[];
  idConcepto: number | null;
  monto: number | null;
  tipoValor: HaberDescuentoTipoValor;
  /** Día en que ocurrió (solo del mes). */
  fecha: string;
  motivo: CodigoMotivoAusencia | '';
  desde: string;
  hasta: string;
  cuotas: number | null;
  periodicidad: PeriodicidadHd;
  idContrato: number | null;
  cantidad: number | null;
  unidad: UnidadMovimiento;
  referencia: string;
  observacion: string;
  /** El movimiento queda esperando autorización en vez de listo. */
  autorizaOtraPersona: boolean;
}

export type CampoFormularioMovimiento =
  | 'personas'
  | 'idConcepto'
  | 'monto'
  | 'fecha'
  | 'motivo'
  | 'desde'
  | 'hasta'
  | 'cuotas'
  | 'cantidad'
  | 'referencia';

export type ErroresFormularioMovimiento = Partial<Record<CampoFormularioMovimiento, string>>;
