import type {
  EstadoNomina,
  NominaPeriodoResumen,
  PasoSiguienteNomina,
} from '../models/nomina-periodo.models';
import {
  ETIQUETA_PASO_NOMINA,
  ORDEN_PASOS_NOMINA,
  type PayrollStepId,
} from '../models/nomina-generador.models';

const TRANSICIONES: Record<EstadoNomina, readonly EstadoNomina[]> = {
  borrador: ['dotacion_generada', 'anulada'],
  dotacion_generada: ['en_revision', 'anulada'],
  en_revision: ['calculada', 'anulada'],
  calculada: ['en_revision', 'validada', 'anulada'],
  validada: ['en_revision', 'aprobada', 'anulada'],
  aprobada: ['en_revision', 'liquidada', 'cerrada', 'anulada'],
  liquidada: ['en_revision', 'cerrada', 'anulada'],
  cerrada: ['reabierta'],
  reabierta: [
    'en_revision',
    'calculada',
    'validada',
    'aprobada',
    'liquidada',
    'cerrada',
    'anulada',
  ],
  anulada: [],
};

export function puedeTransicionarNomina(origen: EstadoNomina, destino: EstadoNomina): boolean {
  return origen === destino || TRANSICIONES[origen].includes(destino);
}

export function exigirTransicionNomina(origen: EstadoNomina, destino: EstadoNomina): void {
  if (!puedeTransicionarNomina(origen, destino)) {
    throw new Error(`Transición de nómina no permitida: ${origen} → ${destino}.`);
  }
}

export function estadoNominaBloqueaEdicion(estado: EstadoNomina): boolean {
  return estado === 'liquidada' || estado === 'cerrada' || estado === 'anulada';
}

export function proximoPasoNomina(estado: EstadoNomina): PasoSiguienteNomina {
  switch (estado) {
    case 'borrador': return 'parametros';
    case 'dotacion_generada': return 'dotacion';
    case 'en_revision':
    case 'reabierta': return 'movimientos';
    case 'calculada': return 'cierre';
    case 'validada': return 'cierre';
    case 'aprobada': return 'cierre';
    case 'liquidada': return 'cierre';
    case 'cerrada': return 'sin_accion';
    case 'anulada': return 'sin_accion';
  }
}

const PASO_GENERADOR_POR_PROXIMO: Record<PasoSiguienteNomina, PayrollStepId | null> = {
  parametros: 'parameters',
  dotacion: 'dotacion',
  movimientos: 'movements',
  calculo: 'calculation',
  validacion: 'closure',
  cierre: 'closure',
  liquidaciones: 'closure',
  sin_accion: null,
};

export interface PasoNominaEnCurso {
  paso: PayrollStepId;
  /** Posición del paso, desde 1. */
  numero: number;
  total: number;
  etiqueta: string;
}

/**
 * G5 · Única escala de avance: los 5 pasos del Generador. Los 10 estados de la
 * nómina se traducen al paso en que se trabaja; una nómina cerrada o anulada
 * no tiene paso en curso.
 */
export function pasoNominaEnCurso(estado: EstadoNomina): PasoNominaEnCurso | null {
  const paso = PASO_GENERADOR_POR_PROXIMO[proximoPasoNomina(estado)];
  if (!paso) return null;
  return {
    paso,
    numero: ORDEN_PASOS_NOMINA.indexOf(paso) + 1,
    total: ORDEN_PASOS_NOMINA.length,
    etiqueta: ETIQUETA_PASO_NOMINA[paso],
  };
}

/** Texto de avance: «Paso 4 de 5 · Cálculo». */
export function textoPasoNomina(paso: Pick<PasoNominaEnCurso, 'numero' | 'total' | 'etiqueta'>): string {
  return `Paso ${paso.numero} de ${paso.total} · ${paso.etiqueta}`;
}

export function nominaRequiereAccion(estado: EstadoNomina): boolean {
  return estado !== 'cerrada' && estado !== 'anulada';
}

export function prioridadNomina(resumen: NominaPeriodoResumen): number {
  if (resumen.totalIncidenciasCriticas > 0) return 0;
  if (
    resumen.estado === 'aprobada'
    || resumen.estado === 'liquidada'
    || resumen.estado === 'reabierta'
  ) return 1;
  if (nominaRequiereAccion(resumen.estado)) return 2;
  return 3;
}
