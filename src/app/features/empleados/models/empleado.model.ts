import { Tables } from '../../../core/models/database.types';

export type { EmpleadoEstado, EmpleadoListado as Empleado } from './empleado-listado.model';

export type EmpleadoSexo = 'M' | 'F' | 'O';
export type TipoContrato = NonNullable<Tables<'contrato'>['codigo_tipo_contrato']>;
export type TipoGratificacion = Tables<'remuneracion'>['tipo_gratificacion'];
export type TipoEstadoCivil = NonNullable<Tables<'persona'>['estado_civil']>;
export type TipoRegimenPrevisional = Tables<'prevision'>['tipo_prevision'];
export type RelacionLaboral = 'CONTRATO' | 'HONORARIOS';
export type CasaParticularModalidad = 'PUERTAS_AFUERA' | 'PUERTAS_ADENTRO';
export type CasaParticularRegistroDtEstado = 'PENDIENTE' | 'REGISTRADO' | 'NO_APLICA';
/** Calificación del puesto por la Comisión Ergonómica Nacional (Ley 19.404). */
export type TipoTrabajoPesado = 'PESADO' | 'MENOS_PESADO';

export function normalizarTipoTrabajoPesado(valor: unknown): TipoTrabajoPesado | null {
  return valor === 'PESADO' || valor === 'MENOS_PESADO' ? valor : null;
}

/** Régimen tributario del APV. A: bonificación del Estado. B: rebaja el impuesto del mes. */
export type RegimenApv = 'A' | 'B';

export function normalizarRegimenApv(valor: unknown): RegimenApv | null {
  return valor === 'A' || valor === 'B' ? valor : null;
}

export type CausalExclusionJornada =
  | 'ALTA_RESPONSABILIDAD'
  | 'SIN_FISCALIZACION_SUPERIOR_INMEDIATA';
