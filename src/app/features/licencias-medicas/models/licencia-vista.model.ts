import type { LicenciaMedica, LicenciaMedicaTipo } from './licencia-medica.model';

export type VistaLicencias = 'todas' | 'revisar' | 'vinculada' | 'rechazada';
export type EstadoLicenciaVista = Exclude<VistaLicencias, 'todas'>;

/** Una licencia lista para mostrar. */
export interface LicenciaFila {
  id: number;
  licencia: LicenciaMedica;
  nombre: string;
  /** Departamento, o qué falta si no se sabe de quién es. */
  area: string;
  folio: string;
  tipo: string;
  tipoTexto: string;
  /** Primer día (aaaa-mm-dd): ordena la columna Vigencia. */
  desde: string;
  vigencia: string;
  dias: number | null;
  estado: EstadoLicenciaVista;
  estadoTexto: string;
  /** Lo que falta revisar va primero. */
  ordenEstado: number;
  llegoPor: string;
  fechaCreacion: string;
  busqueda: string;
}

/** Una licencia en la tira de días del mes. */
export interface BarraReposo {
  id: number;
  nombre: string;
  texto: string;
  /** Días del mes, desde 1. */
  desde: number;
  hasta: number;
  porRevisar: boolean;
}

export interface FormularioLicencia {
  idPersona: number | null;
  tipo: LicenciaMedicaTipo | '';
  folio: string;
  desde: string;
  hasta: string;
  /** Solo dígitos; vacío si aún no se conoce. */
  subsidio: string;
  nota: string;
}

/** En qué va la nómina de un mes: cambia lo que hay que hacer después de vincular. */
export type NominaDelMes = 'abierta' | 'calculada' | 'liquidada';
