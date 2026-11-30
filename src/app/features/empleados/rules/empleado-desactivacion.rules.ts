import { etiquetaPeriodoDesdeYm } from '../../../core/services/periodo-activo.service';
import type { NominaDePersona } from '../models/empleado-listado.model';

/** Cualquier otro estado bloquea, también uno nuevo que la base agregue después. */
const ESTADOS_QUE_NO_BLOQUEAN: ReadonlySet<string> = new Set(['cerrada', 'anulada']);

/**
 * Períodos (`aaaa-mm`) de las nóminas que impiden desactivar a la persona (REQ-021).
 * Sin repetir y en orden ascendente. Lista vacía = se puede desactivar.
 *
 * Estados posibles de `nomina_periodo.estado`: borrador, dotacion_generada, en_revision,
 * calculada, validada, aprobada, liquidada, cerrada, reabierta, anulada.
 *
 * Criterio (normativa chilena): una nómina bloquea mientras el mes tenga obligaciones abiertas
 * con el trabajador. Esas obligaciones son pagar con liquidación (art. 54 CT), declarar y pagar
 * cotizaciones en Previred (DL 3.500 art. 19) y presentar el LRE (art. 62 bis CT). Solo
 * `cerrada` (todo cumplido) y `anulada` (sin efecto legal) dejan de bloquear. `liquidada`
 * todavía bloquea: el pago está hecho, pero las declaraciones del mes no.
 */
export function periodosQueBloqueanDesactivacion(nominas: readonly NominaDePersona[]): string[] {
  const periodos = nominas
    .filter((nomina) => !ESTADOS_QUE_NO_BLOQUEAN.has(nomina.estado))
    .map((nomina) => nomina.periodo);

  return [...new Set(periodos)].sort();
}

export interface BloqueoDesactivacion {
  id: number;
  nombre: string;
  periodos: string[];
}

/** Personas que no se pueden desactivar, con los períodos que lo impiden. */
export function bloqueosDesactivacion(
  personas: readonly { id: number; nombre: string }[],
  nominasPorPersona: ReadonlyMap<number, readonly NominaDePersona[]>,
): BloqueoDesactivacion[] {
  return personas
    .map(({ id, nombre }) => ({
      id,
      nombre,
      periodos: periodosQueBloqueanDesactivacion(nominasPorPersona.get(id) ?? []),
    }))
    .filter(({ periodos }) => periodos.length > 0);
}

/** Motivo que se muestra en vez de la confirmación cuando hay nóminas que bloquean. */
export function mensajeBloqueoDesactivacion(nombre: string, periodos: readonly string[]): string {
  const lista = listarPeriodos(periodos);
  if (periodos.length === 1) {
    return `${nombre} está incluido en la nómina de ${lista}. Retírelo de la dotación o cierre esa nómina.`;
  }
  return `${nombre} está incluido en las nóminas de ${lista}. Retírelo de la dotación o cierre esas nóminas.`;
}

/** Resumen de la acción masiva; el detalle por persona va con `detalleBloqueo`. */
export function mensajeBloqueoMasivo(cantidad: number): string {
  return cantidad === 1
    ? 'No se desactivó 1 empleado porque está en nóminas sin cerrar. Retírelo de la dotación o cierre esas nóminas.'
    : `No se desactivaron ${cantidad} empleados porque están en nóminas sin cerrar. Retírelos de la dotación o cierre esas nóminas.`;
}

export function detalleBloqueo({ nombre, periodos }: BloqueoDesactivacion): string {
  return `${nombre}: ${listarPeriodos(periodos)}`;
}

function listarPeriodos(periodos: readonly string[]): string {
  const etiquetas = periodos.map(etiquetaPeriodoDesdeYm);
  return etiquetas.length <= 1
    ? etiquetas.join('')
    : `${etiquetas.slice(0, -1).join(', ')} y ${etiquetas[etiquetas.length - 1]}`;
}
