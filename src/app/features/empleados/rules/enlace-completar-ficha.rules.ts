import type { ParamMap, Params } from '@angular/router';

import type { ClaveTabFichaEmpleado } from './ficha-empleado-presentacion.rules';

/** Pestañas de la ficha con datos que se corrigen para la nómina. */
export type SeccionCorregibleFicha = Extract<
  ClaveTabFichaEmpleado,
  'general' | 'laboral' | 'remuneracion' | 'prevision' | 'pago'
>;

/** Desde dónde se abrió la ficha: una nómina en el paso Cálculo o el alta de una nómina. */
export type OrigenCompletarFicha = { tipo: 'nomina'; nominaId: string } | { tipo: 'nueva-nomina' };

export interface EnlaceFicha {
  ruta: string[];
  queryParams: Params;
}

export interface ContextoCompletarFicha {
  /** null: la ficha abre su primer dato pendiente. */
  seccion: SeccionCorregibleFicha | null;
  volver: EnlaceFicha;
}

const SECCIONES: readonly SeccionCorregibleFicha[] = [
  'general',
  'laboral',
  'remuneracion',
  'prevision',
  'pago',
];
const NUEVA_NOMINA = 'nueva';
const RUTA_NOMINAS = '/remuneraciones/nominas';
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function enlaceCompletarFicha(
  idPersona: number,
  origen: OrigenCompletarFicha,
  seccion: SeccionCorregibleFicha | null = null,
): EnlaceFicha {
  return {
    ruta: ['/empleados', String(idPersona)],
    queryParams: {
      desdeNomina: origen.tipo === 'nomina' ? origen.nominaId : NUEVA_NOMINA,
      ...(seccion ? { seccion } : {}),
    },
  };
}

/**
 * Lee el enlace al abrir la ficha. La vuelta se arma aquí con un id de nómina válido:
 * nunca se navega a una ruta que venga escrita en la URL.
 */
export function leerContextoCompletarFicha(params: ParamMap): ContextoCompletarFicha | null {
  const volver = enlaceVolver(params.get('desdeNomina'));
  if (!volver) return null;
  const seccion = SECCIONES.find((clave) => clave === params.get('seccion')) ?? null;
  return { seccion, volver };
}

function enlaceVolver(desdeNomina: string | null): EnlaceFicha | null {
  if (desdeNomina === NUEVA_NOMINA) {
    return { ruta: [RUTA_NOMINAS], queryParams: { nueva: '1' } };
  }
  if (desdeNomina && UUID.test(desdeNomina)) {
    return { ruta: [RUTA_NOMINAS, desdeNomina], queryParams: { paso: 'calculation' } };
  }
  return null;
}
