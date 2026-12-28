import type { EnvioDeclaracion } from '../../remuneraciones-salidas/rules/envio-declaracion.rules';
import type { PreviredOrigenMapeo } from '../rules/previred-mapeo.rules';

export type PreviredTipoMovimiento = 'haber' | 'descuento' | 'cotizacion';

export interface PreviredLineaExport {
  rut: string;
  nombreTrabajador: string;
  codigoMovimiento: string;
  glosa: string;
  monto: number;
  tipo: PreviredTipoMovimiento;
  origenMapeo: PreviredOrigenMapeo;
}

export type PreviredNivelAdvertencia = 'bloqueo' | 'revision';

/** Parte de la ficha donde se corrige una advertencia. */
export type PreviredSeccionFicha = 'general' | 'laboral' | 'prevision';

export interface PreviredAdvertencia {
  nivel: PreviredNivelAdvertencia;
  mensaje: string;
  /** Sin sección: no se arregla en la ficha del trabajador. */
  seccion?: PreviredSeccionFicha;
  /** Se corrige calculando de nuevo la nómina. */
  recalcular?: boolean;
  /** Se corrige en los datos de la empresa. */
  empresa?: boolean;
  /** Se corrige en Parámetros, en los datos del mes. */
  parametros?: boolean;
}

export type PreviredConceptoObservacionTipo = 'sin_codigo_previred' | 'mapeo_provisional';

/** Concepto de liquidación excluido o con mapeo provisional en export Previred. */
export interface PreviredConceptoObservacion {
  nombreTrabajador: string;
  rut: string;
  nombreConcepto: string;
  codigoConcepto: string;
  codigoLre: string | null;
  monto: number;
  tipo: PreviredConceptoObservacionTipo;
  motivo: string;
}

export interface PreviredBorradorExport {
  periodo: string;
  empresaNombre: string;
  idNominaPeriodo: string | null;
  idLiquidacionPeriodo: number;
  versionLiquidacion: number;
  totalTrabajadores: number;
  lineas: PreviredLineaExport[];
  advertencias: PreviredAdvertencia[];
  conceptosObservacion: PreviredConceptoObservacion[];
  lineasOmitidas: number;
  conceptosSinCodigo: number;
  conceptosSinMapeoCatalogo: number;
  listoParaEnvio: boolean;
}

export type PreviredCanalExportacion =
  | 'csv_borrador'
  | 'archivo_oficial_rem_v1'
  | 'archivo_oficial_105_posicion';

/** Fechas `dd-mm-aaaa`; una contratación no lleva «hasta» y un retiro no lleva «desde». */
export interface MovimientoInformadoPrevired {
  codigo: number;
  desde: string;
  hasta: string;
}

/** Fila por trabajador de la pantalla Previred (ficha, montos y si entra al archivo 105). */
export interface PreviredTrabajadorFila {
  idLiquidacionTrabajador: number;
  idPersona: number | null;
  rut: string;
  nombreTrabajador: string;
  afp: string | null;
  salud: string | null;
  seguroCesantia: boolean | null;
  diasTrabajados: number | null;
  baseImponible: number;
  cotizacionAfp: number;
  cotizacionSalud: number;
  cotizacionCesantia: number;
  /** Lo que se paga en la planilla: cotizaciones del trabajador más aportes de la empresa. */
  totalPlanilla: number;
  /** Conceptos que forman el total, con su monto. */
  cotizaciones: readonly { nombre: string; monto: number; aporteEmpresa: boolean }[];
  /** Campos 15 a 17 del archivo. */
  movimiento: MovimientoInformadoPrevired;
  /** Cada uno en su línea adicional. */
  otrosMovimientos: readonly MovimientoInformadoPrevired[];
  /** Entra al archivo 105 (tiene ficha y RUT válidos). */
  exportable: boolean;
  advertencias: PreviredAdvertencia[];
}

export interface PreviredArchivo105Resumen {
  formato: string;
  periodo: string;
  contenido: string;
  totalTrabajadores: number;
  totalLineas: number;
  listoParaEnvio105: boolean;
  conceptosSinCampoArchivo: number;
  trabajadoresSinDatos: number;
  advertencias: PreviredAdvertencia[];
  trabajadores?: PreviredTrabajadorFila[];
}

export interface PreviredExportacionRegistro {
  idPreviredExportacion: number;
  idLiquidacionPeriodo: number;
  idNominaPeriodo: string | null;
  periodo: string;
  versionLiquidacion: number;
  usuarioLabel: string;
  canal: PreviredCanalExportacion;
  totalLineas: number;
  totalTrabajadores: number;
  conceptosSinMapeo: number;
  conceptosSinCodigo: number;
  exportadoEn: string;
  /** Envío ya hecho que se anotó en este registro. */
  envio: EnvioDeclaracion | null;
}
