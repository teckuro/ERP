import type { ParamMap, Params } from '@angular/router';

import type { ClaveTabFichaEmpleado } from './ficha-empleado-presentacion.rules';

/** Pestañas de la ficha con datos que se corrigen para la nómina. */
export type SeccionCorregibleFicha = Extract<
  ClaveTabFichaEmpleado,
  'general' | 'laboral' | 'remuneracion' | 'prevision' | 'pago'
>;

/** Desde dónde se abrió la ficha: una nómina en el paso Cálculo, su alta o una declaración. */
export type OrigenCompletarFicha =
  | { tipo: 'nomina'; nominaId: string }
  | { tipo: 'nueva-nomina' }
  | { tipo: 'declaracion'; nominaId: string; pestana: 'lre' | 'previred' };

export interface EnlaceFicha {
  ruta: string[];
  queryParams: Params;
}

export interface ContextoCompletarFicha {
  /** null: la ficha abre su primer dato pendiente. */
  seccion: SeccionCorregibleFicha | null;
  volver: EnlaceFicha;
  etiquetaVolver: string;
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
const RUTA_DECLARACIONES = '/remuneraciones/declaraciones';
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function enlaceCompletarFicha(
  idPersona: number,
  origen: OrigenCompletarFicha,
  seccion: SeccionCorregibleFicha | null = null,
): EnlaceFicha {
  return {
    ruta: ['/empleados', String(idPersona)],
    queryParams: {
      desdeNomina: origen.tipo === 'nueva-nomina' ? NUEVA_NOMINA : origen.nominaId,
      ...(origen.tipo === 'declaracion' ? { declaracion: origen.pestana } : {}),
      ...(seccion ? { seccion } : {}),
    },
  };
}

/**
 * Lee el enlace al abrir la ficha. La vuelta se arma aquí con un id de nómina válido:
 * nunca se navega a una ruta que venga escrita en la URL.
 */
export function leerContextoCompletarFicha(params: ParamMap): ContextoCompletarFicha | null {
  const declaracion = params.get('declaracion');
  const volver = enlaceVolver(params.get('desdeNomina'), declaracion);
  if (!volver) return null;
  const seccion = SECCIONES.find((clave) => clave === params.get('seccion')) ?? null;
  const etiquetaVolver =
    volver.ruta[0] === RUTA_DECLARACIONES ? 'Volver a Declaraciones' : 'Volver a la nómina';
  return { seccion, volver, etiquetaVolver };
}

function enlaceVolver(desdeNomina: string | null, declaracion: string | null): EnlaceFicha | null {
  if (desdeNomina === NUEVA_NOMINA) {
    return { ruta: [RUTA_NOMINAS], queryParams: { nueva: '1' } };
  }
  if (desdeNomina && UUID.test(desdeNomina)) {
    if (declaracion === 'lre' || declaracion === 'previred') {
      return {
        ruta: [RUTA_DECLARACIONES],
        queryParams: { pestana: declaracion, nominaPeriodoId: desdeNomina },
      };
    }
    return { ruta: [RUTA_NOMINAS, desdeNomina], queryParams: { paso: 'calculation' } };
  }
  return null;
}
