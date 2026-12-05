import type { EmpleadoEstado, EmpleadoListado } from '../models/empleado-listado.model';
import type {
  EmpleadoFichaDiagnostico,
  EmpleadoFichaValidacionTab,
} from './empleado-ficha-validacion.rules';

/** Bloques que forman la ficha, en el orden en que se muestran (REQ-020). */
export const BLOQUES_FICHA: readonly EmpleadoFichaValidacionTab[] = [
  'general',
  'laboral',
  'remuneracion',
  'prevision',
  'pago',
];

/** Hablan del avance del alta o del estado laboral, no de los datos: no cuentan para la completitud. */
export const ITEMS_DE_PROCESO: ReadonlySet<string> = new Set([
  'alta.basica',
  'alta.avanzada',
  'employee.status',
]);

export interface CompletitudFicha {
  /** Bloques completos ÷ bloques obligatorios, de 0 a 100. */
  porcentaje: number;
  bloquesCompletos: number;
  /** Bloques que aplican: un bloque sin datos obligatorios (honorarios) no cuenta. */
  totalBloques: number;
  completa: boolean;
  bloquesPendientes: EmpleadoFichaValidacionTab[];
  /** Honorarios no participa en la nómina dependiente. */
  participaEnNomina: boolean;
}

export type AptitudFicha = 'apta' | 'por_validar' | 'no_apta' | 'no_aplica';

/**
 * Regla única de completitud (REQ-020): la usan el listado, la ficha, el alta y el Resumen.
 * Un bloque está completo cuando no tiene datos obligatorios pendientes; los avisos no lo bajan.
 */
export function calcularCompletitudFicha(
  diagnostico: Pick<EmpleadoFichaDiagnostico, 'items' | 'relacionLaboral'>,
): CompletitudFicha {
  const obligatorios = diagnostico.items.filter(
    (item) =>
      item.visible &&
      item.blocking &&
      item.severity === 'error' &&
      !ITEMS_DE_PROCESO.has(item.id),
  );
  const aplicables = BLOQUES_FICHA.filter((bloque) =>
    obligatorios.some((item) => item.tabFicha === bloque),
  );
  const bloquesPendientes = aplicables.filter((bloque) =>
    obligatorios.some((item) => item.tabFicha === bloque && !item.complete),
  );
  const totalBloques = aplicables.length;
  const bloquesCompletos = totalBloques - bloquesPendientes.length;

  return {
    porcentaje: totalBloques === 0 ? 0 : Math.round((bloquesCompletos / totalBloques) * 100),
    bloquesCompletos,
    totalBloques,
    completa: totalBloques > 0 && bloquesPendientes.length === 0,
    bloquesPendientes,
    participaEnNomina: diagnostico.relacionLaboral !== 'HONORARIOS',
  };
}

export interface ResolverAptitudInput {
  estado: EmpleadoEstado | string;
  estadoFicha: string;
  pasoAltaAvanzada: number | null;
  /** `persona.apto_para_remuneraciones`: lo que usa la base para armar la nómina. */
  aptoRegistrado: boolean;
  /** `null` si la pantalla no evaluó los datos de la ficha: se confía en lo registrado. */
  completitud: Pick<CompletitudFicha, 'completa' | 'participaEnNomina'> | null;
}

/**
 * Apto = ficha completa y estado Activo (REQ-020). Además exige el registro en la base, que es
 * lo que lee la nómina: si la ficha está completa y falta ese registro, queda «por validar».
 */
export function resolverAptitudFicha(input: ResolverAptitudInput): AptitudFicha {
  if (input.completitud?.participaEnNomina === false) {
    return 'no_aplica';
  }

  const altaTerminada = input.pasoAltaAvanzada === null && input.estadoFicha !== 'BORRADOR';
  if (!altaTerminada || input.completitud?.completa === false) {
    return 'no_apta';
  }

  const registrada = input.estadoFicha === 'VALIDO' && input.aptoRegistrado;
  if (input.estado === 'activo' && registrada) {
    return 'apta';
  }

  const puedeValidarse = input.estado === 'activo' || input.estado === 'en_proceso';
  return puedeValidarse && input.completitud?.completa === true ? 'por_validar' : 'no_apta';
}

export function aptitudEmpleado(empleado: EmpleadoListado): AptitudFicha {
  return resolverAptitudFicha({
    estado: empleado.estado,
    estadoFicha: empleado.estadoFicha,
    pasoAltaAvanzada: empleado.pasoAltaAvanzada ?? null,
    aptoRegistrado: empleado.aptoParaRemuneraciones,
    completitud: empleado.completitud ?? null,
  });
}

export function esEmpleadoApto(empleado: EmpleadoListado): boolean {
  return aptitudEmpleado(empleado) === 'apta';
}

/** Fichas en alta o activas a las que les falta algo para la nómina. Es el universo de la Bandeja. */
export function fichaRequiereAtencion(empleado: EmpleadoListado): boolean {
  const enGestion =
    empleado.estado === 'borrador' ||
    empleado.estado === 'en_proceso' ||
    empleado.estado === 'activo';
  const aptitud = aptitudEmpleado(empleado);

  return enGestion && aptitud !== 'apta' && aptitud !== 'no_aplica';
}

/**
 * El registro dice apta, pero la regla ya no: pasa cuando la regla cambia (p. ej. la jornada
 * máxima de 42 h) o cuando los datos se cargan fuera de la ficha. La nómina lee el registro.
 */
export function aptitudRegistradaDesactualizada(
  empleado: Pick<EmpleadoListado, 'estadoFicha' | 'aptoParaRemuneraciones'>,
  aptaSegunRegla: boolean,
): boolean {
  return empleado.estadoFicha === 'VALIDO' && empleado.aptoParaRemuneraciones && !aptaSegunRegla;
}
