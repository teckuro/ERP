import type { NominaPeriodoResumen } from '../../nomina-mensual/models/nomina-periodo.models';

/** Las seis etapas del proceso del mes, en el orden del menú. */
export type IdEtapaMes =
  'parametros' | 'movimientos' | 'nomina' | 'liquidaciones' | 'pagos' | 'declaraciones';

/**
 * `espera`: todavía no corresponde, depende de una etapa anterior. `sin-datos`: no se pudo
 * consultar o el perfil no la ve; nunca se da por lista.
 */
export type EstadoEtapaMes = 'lista' | 'pendiente' | 'espera' | 'sin-datos';

export interface EtapaMes {
  id: IdEtapaMes;
  nombre: string;
  estado: EstadoEtapaMes;
  /** Cómo va, en dos o tres palabras. Ej.: «Falta 1 de 3». */
  nota: string;
  /** Qué hay que hacer, para el aviso y la lista de pendientes. */
  titulo: string;
  detalle: string;
  accion: string;
  /** Pantalla de la etapa: es lo que abre su pendiente en Resumen. */
  pantalla: string;
  /** Dónde se hace la tarea; puede ser otra pantalla. Ej.: revisar una licencia. */
  ruta: string;
  queryParams?: Record<string, string>;
  /** El perfil no tiene «Ver» en el módulo: se nombra la etapa, sin enlace. */
  sinAcceso?: boolean;
  /** Pendiente que se resuelve en una etapa anterior: no se ofrece como tarea propia. */
  dependeDeOtra?: boolean;
  /** Se hace cuando no queda otra tarea: cerrar la nómina. */
  alFinal?: boolean;
}

export interface AvanceMes {
  etapas: EtapaMes[];
  listas: number;
  /** Primera etapa que se puede trabajar ahora. Cerrar la nómina va al final. */
  siguiente: EtapaMes | null;
}

/** Situación de los parámetros, con las mismas palabras de su pantalla. */
export interface ParametrosDelMes {
  listos: boolean;
  nota: string;
  titulo: string;
  detalle: string;
}

export interface LiquidacionesDelMes {
  generadas: number;
  porAutorizar: number;
  /** Con una rectificación pedida: se resuelven en la nómina, no autorizando. */
  porRectificar: number;
  /** Personas con algo por pagar; lo pagado con una versión anterior no cuenta. */
  porPagar: number;
}

/** Datos del mes ya consultados. `null` = no se pudo consultar. */
export interface EntradaAvanceMes {
  periodoYm: string;
  etiquetaMes: string;
  parametros: ParametrosDelMes | null;
  movimientos: { registrados: number; porAutorizar: number } | null;
  licenciasPorRevisar: number | null;
  nominas: readonly NominaPeriodoResumen[] | null;
  liquidaciones: LiquidacionesDelMes | null;
  declaraciones: { previred: boolean; libro: boolean } | null;
  sinAcceso: readonly IdEtapaMes[];
  /** El perfil no ve licencias: no frena la etapa, pero se dice. */
  sinVerLicencias?: boolean;
  /** El plan de la empresa no incluye la pantalla Pagos. */
  sinPagos?: boolean;
}
