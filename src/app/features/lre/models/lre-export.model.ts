import type { EnvioDeclaracion } from '../../remuneraciones-salidas/rules/envio-declaracion.rules';

export interface LreLineaExport {
  rut: string;
  nombreTrabajador: string;
  codigoLre: string;
  nombreConcepto: string;
  monto: number;
  tipo: string;
}

/** Fila del libro: un trabajador con sus montos por código y sus datos de identificación. */
export interface LreTrabajadorLibro {
  idLiquidacionTrabajador: number;
  idPersona: number | null;
  rut: string;
  nombreTrabajador: string;
  cargo: string | null;
  diasTrabajados: number | null;
  sueldoBase: number;
  baseImponible: number;
  totalHaberes: number;
  cotizacionAfp: number;
  cotizacionSalud: number;
  seguroCesantia: number;
  impuesto: number;
  totalDescuentos: number;
  liquido: number;
  lineas: LreLineaExport[];
  /** Columnas 11xx (código → valor). Vacío si aún no se cargaron los datos de la ficha. */
  identificacion: Record<string, string>;
  pendientes: LreDatoPendienteExport[];
  /** Datos por revisar antes de enviar: no impiden el envío. */
  avisos: string[];
  /** Sus montos ya suman la diferencia de una rectificación. */
  rectificado?: boolean;
}

export interface LreDatoPendienteExport {
  codigo: string;
  campo: string;
  motivo: string;
}

/** Concepto de la liquidación que no entra al libro porque le falta el código LRE. */
export interface LreConceptoSinCodigo {
  idLiquidacionTrabajador: number;
  /** Sin concepto del catálogo no hay dónde guardar el código. */
  idConcepto: number | null;
  tipo: string;
  nombreConcepto: string;
  nombreTrabajador: string;
  rut: string;
  monto: number;
}

export interface LreBorradorExport {
  periodo: string;
  empresaNombre: string;
  idNominaPeriodo: string | null;
  idLiquidacionPeriodo: number;
  versionLiquidacion: number;
  totalTrabajadores: number;
  lineas: LreLineaExport[];
  conceptosSinCodigoLre: number;
  /** Conceptos completos: todos los conceptos exportables tienen código LRE. */
  listoParaEnvio: boolean;
  /** Una fila por trabajador (vista del libro). */
  trabajadores?: LreTrabajadorLibro[];
  conceptosSinCodigo?: LreConceptoSinCodigo[];
  /** Trabajadores con datos de identificación pendientes para la DT. */
  trabajadoresConPendientes?: number;
  /** Se cargaron los datos de la ficha y de la empresa (columnas 11xx). */
  identificacionCargada?: boolean;
}

export type LreCanalExportacion = 'csv_borrador' | 'formato_dt_v1' | 'formato_oficial_dt';

export interface LreExportacionRegistro {
  idLreExportacion: number;
  idLiquidacionPeriodo: number;
  idNominaPeriodo: string | null;
  periodo: string;
  versionLiquidacion: number;
  usuarioLabel: string;
  canal: LreCanalExportacion;
  totalLineas: number;
  totalTrabajadores: number;
  conceptosSinCodigo: number;
  exportadoEn: string;
  /** Envío ya hecho que se anotó en este registro. */
  envio: EnvioDeclaracion | null;
}
