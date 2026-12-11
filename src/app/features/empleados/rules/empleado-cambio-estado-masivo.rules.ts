import type { MessageBoxSection } from '../../../shared/components/ui/feedback/message-box/message-box.types';
import type { EmpleadoListado, EstadoMasivoEmpleado } from '../models/empleado-listado.model';
import { detalleBloqueo, type BloqueoDesactivacion } from './empleado-desactivacion.rules';

const ESTADOS_MASIVOS: ReadonlySet<string> = new Set<EstadoMasivoEmpleado>([
  'en_proceso',
  'activo',
  'suspendido',
  'inactivo',
  'desvinculado',
  'bloqueado',
]);

/** `null` si la acción no trae un estado conocido: en ese caso no se escribe nada. */
export function estadoMasivoDesdeValor(value: string | undefined): EstadoMasivoEmpleado | null {
  return value !== undefined && ESTADOS_MASIVOS.has(value) ? (value as EstadoMasivoEmpleado) : null;
}

/** Quien sigue en el alta guiada no puede cambiar de estado desde la grilla. */
export function altaPendiente(empleado: Pick<EmpleadoListado, 'estado' | 'pasoAltaAvanzada'>): boolean {
  return empleado.estado === 'borrador' || (empleado.pasoAltaAvanzada ?? null) !== null;
}

export interface SeparacionCambioEstado {
  /** Seleccionados a los que hay que cambiar el estado. */
  aCambiar: EmpleadoListado[];
  /** Ya estaban en el estado pedido: no se tocan (no pierden la aptitud ni la fecha de activación). */
  sinCambio: EmpleadoListado[];
  /** Con el alta sin terminar. */
  conAltaPendiente: EmpleadoListado[];
}

export function separarParaCambioEstado(
  seleccionados: readonly EmpleadoListado[],
  destino: EstadoMasivoEmpleado,
): SeparacionCambioEstado {
  const separacion: SeparacionCambioEstado = { aCambiar: [], sinCambio: [], conAltaPendiente: [] };
  for (const empleado of seleccionados) {
    if (altaPendiente(empleado)) {
      separacion.conAltaPendiente.push(empleado);
    } else if (empleado.estado === destino) {
      separacion.sinCambio.push(empleado);
    } else {
      separacion.aCambiar.push(empleado);
    }
  }
  return separacion;
}

/** Seleccionados que no cambiaron de estado por una razón que el usuario debe resolver. */
export interface OmitidosCambioEstado {
  conAltaPendiente: string[];
  fichasIncompletas: string[];
  /** Desvincular exige fecha de término y causal en el contrato. */
  sinDatosTermino: string[];
  enNominasSinCerrar: BloqueoDesactivacion[];
}

export function cantidadOmitidos(omitidos: OmitidosCambioEstado): number {
  return (
    omitidos.conAltaPendiente.length +
    omitidos.fichasIncompletas.length +
    omitidos.sinDatosTermino.length +
    omitidos.enNominasSinCerrar.length
  );
}

export function mensajeOmitidos(omitidos: OmitidosCambioEstado, etiquetaEstado: string): string {
  const cantidad = cantidadOmitidos(omitidos);
  return cantidad === 1
    ? `1 empleado seleccionado no quedó en ${etiquetaEstado}. Revise el motivo y vuelva a intentarlo.`
    : `${cantidad} empleados seleccionados no quedaron en ${etiquetaEstado}. Revise los motivos y vuelva a intentarlo.`;
}

export function seccionesOmitidos(omitidos: OmitidosCambioEstado): MessageBoxSection[] {
  const secciones: MessageBoxSection[] = [];
  if (omitidos.enNominasSinCerrar.length > 0) {
    secciones.push({
      title: 'Están en nóminas sin cerrar',
      text: 'Retírelos de la dotación o cierre esas nóminas.',
      items: omitidos.enNominasSinCerrar.map(detalleBloqueo),
    });
  }
  if (omitidos.fichasIncompletas.length > 0) {
    secciones.push({
      title: 'Ficha incompleta',
      text: 'Complete y valide la ficha para activarlos.',
      items: omitidos.fichasIncompletas,
    });
  }
  if (omitidos.sinDatosTermino.length > 0) {
    secciones.push({
      title: 'Falta fecha de término o causal',
      text: 'Regístrelas en el contrato, desde la ficha, antes de desvincular.',
      items: omitidos.sinDatosTermino,
    });
  }
  if (omitidos.conAltaPendiente.length > 0) {
    secciones.push({
      title: 'Alta sin terminar',
      text: 'Termine el alta desde «Continuar alta».',
      items: omitidos.conAltaPendiente,
    });
  }
  return secciones;
}

/**
 * Aviso de la grilla. Quienes ya estaban en el estado pedido cuentan como listos, para que
 * repetir la acción no se informe como un error.
 */
export function mensajeResultadoCambioEstado(
  etiquetaEstado: string,
  actualizados: number,
  sinCambio: number,
  total: number,
): string {
  if (actualizados === 0 && sinCambio > 0 && sinCambio === total) {
    return total === 1
      ? `El empleado ya estaba en ${etiquetaEstado}.`
      : `Los ${total} empleados ya estaban en ${etiquetaEstado}.`;
  }
  const listos = actualizados + sinCambio;
  const base =
    listos === total
      ? listos === 1
        ? `1 empleado quedó en ${etiquetaEstado}.`
        : `${listos} empleados quedaron en ${etiquetaEstado}.`
      : `${listos} de ${total} empleados quedaron en ${etiquetaEstado}.`;
  if (sinCambio === 0) {
    return base;
  }
  return sinCambio === 1 ? `${base} 1 ya lo estaba.` : `${base} ${sinCambio} ya lo estaban.`;
}

export function estadoResultadoCambioEstado(
  listos: number,
  total: number,
): 'success' | 'partial' | 'error' {
  if (listos === total) {
    return 'success';
  }
  return listos === 0 ? 'error' : 'partial';
}
