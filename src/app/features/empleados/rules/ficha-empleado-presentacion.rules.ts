import type { EvaluacionCompletitudEmpleado } from '../utils/empleado-completitud.rules';
import { BLOQUES_FICHA } from './empleado-completitud-ficha.rules';
import type { PendienteFicha } from './empleado-pendientes-ficha.rules';

export type ClaveTabFichaEmpleado =
  | 'general'
  | 'laboral'
  | 'remuneracion'
  | 'prevision'
  | 'pago'
  | 'documentos'
  | 'historial';

export interface FaltanteFichaEmpleado {
  /** Ítem de la regla de completitud. */
  id: string;
  /** Control del formulario que lo resuelve (`grupo.control`). */
  campo: string;
  obligatorio: boolean;
  claveBloque: ClaveTabFichaEmpleado;
  etiquetaBloque: string;
  mensaje: string;
  severidad: 'critico' | 'revision';
}

const FICHA_BLOQUES_OPERATIVOS: readonly ClaveTabFichaEmpleado[] = BLOQUES_FICHA;

export const ETIQUETAS_TAB_FICHA_EMPLEADO: Record<ClaveTabFichaEmpleado, string> = {
  general: 'General',
  laboral: 'Laboral',
  remuneracion: 'Remuneración',
  prevision: 'Previsión y salud',
  pago: 'Pago',
  documentos: 'Documentos',
  historial: 'Historial',
};

export interface BuildFaltantesDedupInput {
  evaluacion: Pick<EvaluacionCompletitudEmpleado, 'pendientes'>;
  textoPendiente: (pendiente: PendienteFicha) => string;
  maximoElementos?: number;
}

/** Un pendiente por bloque primero, para que ninguno quede oculto por el tope; luego el resto. */
export function buildFaltantesCriticosDedup(input: BuildFaltantesDedupInput): FaltanteFichaEmpleado[] {
  const { evaluacion, textoPendiente, maximoElementos = 5 } = input;
  const unicos = new Map<string, FaltanteFichaEmpleado>();

  for (const pendiente of evaluacion.pendientes) {
    const mensaje = textoPendiente(pendiente);
    const clave = `${pendiente.bloque}|${mensaje}`;
    if (!unicos.has(clave)) {
      unicos.set(clave, {
        id: pendiente.id,
        campo: pendiente.campo ?? '',
        obligatorio: pendiente.obligatorio,
        claveBloque: pendiente.bloque,
        etiquetaBloque: ETIQUETAS_TAB_FICHA_EMPLEADO[pendiente.bloque],
        mensaje,
        severidad: pendiente.obligatorio && BLOQUES_CRITICOS.has(pendiente.bloque) ? 'critico' : 'revision',
      });
    }
  }

  const faltantes = [...unicos.values()];
  const primeros = FICHA_BLOQUES_OPERATIVOS.flatMap((bloque) => {
    const primero = faltantes.find((faltante) => faltante.claveBloque === bloque);
    return primero ? [primero] : [];
  });
  const resto = faltantes.filter((faltante) => !primeros.includes(faltante));

  return [...primeros, ...resto].slice(0, maximoElementos);
}

const BLOQUES_CRITICOS: ReadonlySet<ClaveTabFichaEmpleado> = new Set([
  'pago',
  'remuneracion',
  'prevision',
]);

export function construirPuedeValidarRemuneraciones(input: {
  evaluacion: EvaluacionCompletitudEmpleado;
  pasoAltaAvanzada: number | null;
  estadoLaboral: string;
  estadoFicha: string;
  aptoParaRemuneracionesRegistro: boolean;
}): boolean {
  return (
    input.evaluacion.completitud.participaEnNomina
    && input.pasoAltaAvanzada === null
    && input.estadoLaboral !== 'borrador'
    && input.estadoFicha !== 'BORRADOR'
    && (input.estadoFicha !== 'VALIDO' || !input.aptoParaRemuneracionesRegistro)
    && (input.estadoLaboral === 'en_proceso' || input.estadoLaboral === 'activo')
    && input.evaluacion.bloqueos.length === 0
    && input.evaluacion.defaultsTecnicosDetectados.length === 0
    && input.evaluacion.seccionesPendientes.length === 0
  );
}
