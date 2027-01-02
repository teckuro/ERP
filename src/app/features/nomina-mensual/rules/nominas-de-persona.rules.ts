import type { EstadoNomina, NaturalezaNomina } from '../models/nomina-periodo.models';
import { estadoNominaBloqueaEdicion } from './nomina-periodo-state.rules';

/** Una nómina del mes que incluye a la persona. */
export interface NominaDePersona {
  id: string;
  estado: EstadoNomina;
  naturaleza: NaturalezaNomina;
  calculoVigente: boolean;
}

/** El mes de la persona ya se pagó o se cerró: lo que se registre no cambiaría su sueldo. */
export class NominaCerradaError extends Error {
  constructor(estado: EstadoNomina) {
    super(
      `La nómina de este mes ya está ${estado}, así que este cambio no llegaría al sueldo. ` +
        'Reabra la nómina y vuelva a intentarlo.',
    );
    this.name = 'NominaCerradaError';
  }
}

/** Las que usan lo registrado en Movimientos: un anticipo no lo mira y una anulada ya no cuenta. */
function nominasQueUsanRegistrados(nominas: readonly NominaDePersona[]): NominaDePersona[] {
  return nominas.filter((n) => n.naturaleza !== 'anticipo' && n.estado !== 'anulada');
}

/**
 * Estado que impide cambiar el mes, o `null` si se puede. Sin nómina se puede: la tomará cuando
 * se cree. Con una abierta también, por ejemplo la rectificación de una ya cerrada.
 */
export function estadoQueCierraElMes(nominas: readonly NominaDePersona[]): EstadoNomina | null {
  const propias = nominasQueUsanRegistrados(nominas);
  if (propias.length === 0) return null;
  return propias.some((n) => !estadoNominaBloqueaEdicion(n.estado)) ? null : propias[0].estado;
}

/** Abiertas con un cálculo que deja de servir al cambiar un movimiento. */
export function nominasPorRecalcular(nominas: readonly NominaDePersona[]): string[] {
  return nominasQueUsanRegistrados(nominas)
    .filter((n) => n.calculoVigente && !estadoNominaBloqueaEdicion(n.estado))
    .map((n) => n.id);
}
