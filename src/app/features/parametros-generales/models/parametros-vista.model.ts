import type {
  EmpresaDetalle,
  MetodoDescuentoAusenciasEmpresa,
} from '../../empresas/models/empresa.model';
import type {
  ParametroGeneral,
  ParametrosGeneralesCatalogos,
  ParametrosGeneralesClienteConfig,
  PeriodoRemuneracionEstadoInfo,
} from './parametro-general.model';

export type PestanaParametros =
  'empresa' | 'indicadores' | 'afp' | 'salud' | 'cesantia' | 'impuesto' | 'familiar';

export type EstadoParametroFila = 'confirmar' | 'falta' | 'cambio' | 'igual' | 'vigente';

/** Un parámetro del mes, comparado con el mes anterior. */
export interface ParametroFila {
  id: string;
  pestana: PestanaParametros;
  nombre: string;
  /** Para qué sirve o cómo se aplica. */
  detalle: string;
  anterior: string;
  actual: string;
  estado: EstadoParametroFila;
}

/** Lo cargado para un mes: datos oficiales, catálogos y lo que confirmó la empresa. */
export interface ParametrosMes {
  periodo: string;
  oficial: ParametroGeneral | null;
  catalogos: ParametrosGeneralesCatalogos;
  config: ParametrosGeneralesClienteConfig | null;
}

export interface ParametrosVista {
  actual: ParametrosMes;
  anterior: ParametrosMes;
  /** Lo último que confirmó la empresa antes de este mes: con eso parte el panel. */
  ultimaConfig: ParametrosGeneralesClienteConfig | null;
  periodoRemuneracion: PeriodoRemuneracionEstadoInfo | null;
  empresa: EmpresaDetalle | null;
}

/** Lo que basta para saber si los parámetros del mes están listos. */
export type EstadoParametrosMes = Pick<ParametrosVista, 'actual' | 'periodoRemuneracion'>;

/** La empresa eligió expresamente que no está en una caja de compensación. */
export const SIN_CAJA = 'ninguna';

/** Lo que la empresa define cada mes. */
export interface DatosEmpresaMes {
  /** `null`: todavía no se elige. */
  caja: number | typeof SIN_CAJA | null;
  idMutual: number | null;
  /** Porcentaje que se suma a la cotización básica. */
  tasaAdicional: number;
  ausencias: MetodoDescuentoAusenciasEmpresa;
  gratificacion: boolean;
}
