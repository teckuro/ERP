import type { Linea } from '../rules/calculo-finiquito.rules';

export type EstadoFiniquito = 'revision' | 'aprobado' | 'firmado' | 'pagado' | 'anulado';
export type MinistroDeFe =
  | 'notario'
  | 'inspeccion'
  | 'mi_dt'
  | 'registro_civil'
  | 'sindicato'
  | 'municipal'
  /** Fallecimiento: no firma el trabajador, se deja recibo. */
  | 'recibo';
export type FormaPagoFiniquito = 'transferencia' | 'cheque' | 'efectivo';
export type AccionFiniquito =
  'creado' | 'editado' | 'aprobado' | 'devuelto' | 'firmado' | 'pagado' | 'anulado' | 'eliminado';

export interface Trabajador {
  idContrato: number;
  idPersona: number;
  nombre: string;
  rut: string;
  area: string;
  idSucursal: number | null;
  inicio: string;
  fechaTermino: string | null;
  causalTermino: number | null;
  casaParticular: boolean;
}

export interface Comprobaciones {
  avisoEnviado: boolean;
  cotizacionesPagadas: boolean;
  alimentosRevisado: boolean;
}

export interface Finiquito extends Comprobaciones {
  id: number;
  idContrato: number;
  estado: EstadoFiniquito;
  causal: number;
  termino: string;
  avisoAnticipado: boolean;
  fechaPagoPrevista: string;
  saldoVacaciones: number;
  remuneracionVacaciones: number | null;
  remuneracionVacacionesManual: boolean;
  baseIndemnizacion: number | null;
  baseManual: boolean;
  uf: number | null;
  /** `aaaa-mm` de la UF usada. */
  ufPeriodo: string | null;
  aporteCesantia: number;
  prestamos: number;
  otroPago: number;
  otroPagoGlosa: string;
  idLiquidacion: number | null;
  liquidoUltimoMes: number;
  haberes: Linea[];
  descuentos: Linea[];
  totalHaberes: number;
  totalDescuentos: number;
  total: number;
  plazoPago: string;
  firmadoEl: string | null;
  firmadoAnte: MinistroDeFe | null;
  reserva: string;
  /** Quién recibe el pago por fallecimiento. */
  recibe: string;
  pagadoEl: string | null;
  formaPago: FormaPagoFiniquito | null;
  motivoAnulacion: string;
  trabajador: Trabajador;
}

export interface EventoFiniquito {
  id: number;
  accion: AccionFiniquito;
  fecha: string;
  usuario: string;
}

export interface DatosFiniquitos {
  finiquitos: Finiquito[];
  /** Con contrato vigente o terminado hace poco y sin finiquito vivo. */
  candidatos: Trabajador[];
}

/** Lo que se envía a `finiquito_guardar`. */
export interface DatosGuardar {
  causal: number;
  termino: string;
  avisoAnticipado: boolean;
  fechaPagoPrevista: string;
  saldoVacaciones: number;
  remuneracionVacaciones: number | null;
  remuneracionVacacionesManual: boolean;
  baseIndemnizacion: number | null;
  baseManual: boolean;
  aporteCesantia: number;
  prestamos: number;
  otroPago: number;
  otroPagoGlosa: string;
  idLiquidacion: number | null;
}

export interface GuardarFiniquito {
  id: number | null;
  idContrato: number;
  datos: DatosGuardar;
  totalEsperado: number;
}

export interface Firma {
  fecha: string;
  ante: MinistroDeFe;
  reserva: string;
  /** Solo en fallecimiento. */
  recibe: string;
}

export interface Pago {
  fecha: string;
  forma: FormaPagoFiniquito;
}

export interface Consulta {
  idContrato: number;
  termino: string;
  fechaPago: string;
}

/** Datos del sistema para calcular el finiquito de una persona a una fecha. */
export interface ContextoCalculo extends Consulta {
  saldoVacaciones: number;
  faltaSaldo: boolean;
  feriadosPropios: string[];
  horasSemanales: number | null;
  /** `null`: no hay sueldo en la ficha, o está en una moneda que no se convierte. */
  remuneracionVacaciones: number | null;
  monedaSueldo: string;
  /** `null`: sin liquidaciones de meses completos. */
  base: number | null;
  periodosBase: string[];
  horasExtraHabituales: boolean;
  /** Conceptos sumados a la base que no tienen código del Libro. */
  conceptosSinCodigo: string[];
  conLicencia: boolean;
  liquidacionMes: { id: number; liquido: number; periodo: string } | null;
  /** La liquidación del mes paga más días que los trabajados: no se puede incluir. */
  liquidacionExcedida: boolean;
  uf: number | null;
  ufPeriodo: string | null;
  /** Lo que no se pudo leer. */
  fallos: string[];
}
