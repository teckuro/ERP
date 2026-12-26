/** Etapas que faltan para dejar una nómina calculada en liquidada o cerrada, en su orden. */

import type { EstadoNomina } from '../models/nomina-periodo.models';

export type EtapaCierreNomina = 'validar' | 'aprobar' | 'liquidaciones' | 'cerrar';
/** Hasta dónde llega quien la ejecuta: solo la administración puede cerrar. */
export type DestinoCierreNomina = 'liquidada' | 'cerrada';

const ETAPAS: readonly EtapaCierreNomina[] = ['validar', 'aprobar', 'liquidaciones', 'cerrar'];
const HECHAS: Partial<Record<EstadoNomina, number>> = {
  calculada: 0,
  validada: 1,
  aprobada: 2,
  liquidada: 3,
  cerrada: 4,
};

/**
 * `null`: la nómina todavía no está calculada (o se reabrió o anuló) y no se puede completar.
 * Una nómina aprobada siempre genera liquidaciones: las que tenga son de un cálculo anterior.
 */
export function etapasPendientesCierre(
  estado: EstadoNomina,
  destino: DestinoCierreNomina,
): EtapaCierreNomina[] | null {
  const hechas = HECHAS[estado];
  if (hechas === undefined) return null;
  return ETAPAS.slice(hechas, destino === 'cerrada' ? 4 : 3);
}
