import type { EvaluacionCompletitudEmpleado } from '../utils/empleado-completitud.rules';
import {
  BLOQUES_FICHA,
  resolverAptitudFicha,
  type AptitudFicha,
} from './empleado-completitud-ficha.rules';
import type { PendienteFicha } from './empleado-pendientes-ficha.rules';

export type ClaveTabFichaEmpleado =
  | 'general'
  | 'laboral'
  | 'remuneracion'
  | 'prevision'
  | 'pago'
  | 'documentos'
  | 'historial';

export type EstadoNavegacionFichaEmpleado = 'listo' | 'pendiente' | 'critico' | 'en-curso';

export type EstadoTabFichaEmpleado = 'complete' | 'pending' | 'warning' | 'blocking';

export interface ItemNavegacionFichaEmpleado {
  clave: ClaveTabFichaEmpleado;
  etiqueta: string;
  estado: EstadoNavegacionFichaEmpleado;
  estaActivo: boolean;
}

export interface FaltanteFichaEmpleado {
  claveBloque: ClaveTabFichaEmpleado;
  etiquetaBloque: string;
  mensaje: string;
  severidad: 'critico' | 'revision';
}

export const FICHA_BLOQUES_OPERATIVOS: readonly ClaveTabFichaEmpleado[] = BLOQUES_FICHA;

export const TOTAL_BLOQUES_OPERATIVOS_FICHA = FICHA_BLOQUES_OPERATIVOS.length;

export type FichaShellTone = 'neutral' | 'warning' | 'success' | 'danger';

export interface FichaVisorEstado {
  label: string;
  tone: FichaShellTone;
}

export interface FichaEstadoPanelVm {
  porcentajeAvance: number;
  bloquesOperativosCompletos: number;
  totalBloquesOperativos: number;
  visorLabel: string;
  shellTone: FichaShellTone;
  remuneracionesLabel: string;
  faltantes: FaltanteFichaEmpleado[];
  motivoPrincipal: string;
  mostrarAccion: boolean;
  puedeValidarRemuneraciones: boolean;
  etiquetaAccionPrincipalEvaluada: string;
  etiquetaAccion: string;
  ayudaAccion: string;
}

export const ETIQUETAS_TAB_FICHA_EMPLEADO: Record<ClaveTabFichaEmpleado, string> = {
  general: 'General',
  laboral: 'Laboral',
  remuneracion: 'Remuneración',
  prevision: 'Previsión y salud',
  pago: 'Pago',
  documentos: 'Documentos',
  historial: 'Historial',
};

export function mapearEstadoTabAEstadoNavegacion(
  estadoTab: EstadoTabFichaEmpleado,
  estaActivo: boolean,
): EstadoNavegacionFichaEmpleado {
  if (estaActivo) {
    return 'en-curso';
  }
  switch (estadoTab) {
    case 'complete':
      return 'listo';
    case 'blocking':
      return 'critico';
    case 'warning':
    case 'pending':
    default:
      return 'pendiente';
  }
}

export function etiquetaEstadoNavegacion(estado: EstadoNavegacionFichaEmpleado): string {
  switch (estado) {
    case 'listo':
      return 'Listo';
    case 'critico':
      return 'Crítico';
    case 'en-curso':
      return 'En curso';
    case 'pendiente':
    default:
      return 'Pendiente';
  }
}

export interface BuildFaltantesDedupInput {
  evaluacion: EvaluacionCompletitudEmpleado;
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

export interface BuildMotivoPrincipalInput {
  evaluacion: EvaluacionCompletitudEmpleado;
  faltantes: readonly FaltanteFichaEmpleado[];
  aptoParaRemuneraciones: boolean;
  estadoFichaValido: boolean;
}

export function buildMotivoPrincipal(input: BuildMotivoPrincipalInput): string {
  const { evaluacion, faltantes, aptoParaRemuneraciones, estadoFichaValido } = input;

  if (estadoFichaValido && aptoParaRemuneraciones) {
    return 'Ficha apta para procesos de remuneraciones.';
  }

  if (!evaluacion.completitud.participaEnNomina) {
    return 'Los honorarios no participan en la nómina mensual.';
  }

  if (evaluacion.aptoParaRemuneraciones) {
    return 'La ficha no tiene pendientes bloqueantes. Valídela para incluirla en nómina mensual.';
  }

  const faltantePago = faltantes.find((issue) => issue.claveBloque === 'pago');
  if (faltantePago) {
    return 'Pago impide incluir al trabajador en nómina mensual.';
  }

  const first = faltantes[0];
  if (first) {
    return `${first.etiquetaBloque} impide incluir al trabajador en nómina mensual.`;
  }

  if (evaluacion.bloqueos.length > 0) {
    return 'Hay datos pendientes antes de habilitar remuneraciones.';
  }

  return 'Revise los bloques del expediente antes de continuar.';
}

export function resolveAccionPrincipalTab(
  faltantes: readonly FaltanteFichaEmpleado[],
  evaluacion: EvaluacionCompletitudEmpleado,
): ClaveTabFichaEmpleado {
  const pago = faltantes.find((i) => i.claveBloque === 'pago');
  if (pago) {
    return 'pago';
  }

  return evaluacion.pendientes.find((pendiente) => pendiente.obligatorio)?.bloque ?? 'general';
}

export function buildExpedienteNavItems(input: {
  tabs: ReadonlyArray<{ id: ClaveTabFichaEmpleado; label: string }>;
  tabActivo: ClaveTabFichaEmpleado;
  estadoTab: (idTab: ClaveTabFichaEmpleado) => EstadoTabFichaEmpleado;
}): ItemNavegacionFichaEmpleado[] {
  return input.tabs.map((tab) => {
    const estaActivo = tab.id === input.tabActivo;
    const estado = mapearEstadoTabAEstadoNavegacion(input.estadoTab(tab.id), estaActivo);
    return {
      clave: tab.id,
      etiqueta: tab.label,
      estado,
      estaActivo,
    };
  });
}

export function buildFichaOperativeProgress(
  evaluacion: EvaluacionCompletitudEmpleado,
): Pick<FichaEstadoPanelVm, 'porcentajeAvance' | 'bloquesOperativosCompletos' | 'totalBloquesOperativos'> {
  const { porcentaje, bloquesCompletos, totalBloques } = evaluacion.completitud;

  return {
    porcentajeAvance: porcentaje,
    bloquesOperativosCompletos: bloquesCompletos,
    totalBloquesOperativos: totalBloques,
  };
}

export interface BuildVisorEstadoFichaInput {
  evaluacion: EvaluacionCompletitudEmpleado;
  pasoAltaAvanzada: number | null;
  estadoFicha: string;
  estadoLaboral: string;
  aptitud: AptitudFicha;
}

export function buildVisorEstadoFicha(input: BuildVisorEstadoFichaInput): FichaVisorEstado {
  if (input.estadoLaboral === 'bloqueado') {
    return { label: 'Bloqueado', tone: 'danger' };
  }

  if (input.estadoLaboral === 'desvinculado') {
    return { label: 'Desvinculado', tone: 'danger' };
  }

  if (input.pasoAltaAvanzada !== null || input.estadoFicha === 'BORRADOR') {
    return { label: 'En proceso', tone: 'warning' };
  }

  if (input.aptitud === 'apta') {
    return { label: 'Listo', tone: 'success' };
  }

  if (input.evaluacion.bloqueos.length > 0) {
    return { label: 'En curso', tone: 'warning' };
  }

  if (input.estadoLaboral === 'en_proceso') {
    return { label: 'En proceso', tone: 'warning' };
  }

  if (input.aptitud === 'no_aplica') {
    return { label: 'No aplica', tone: 'neutral' };
  }

  if (input.estadoLaboral === 'activo') {
    return { label: 'Con pendientes', tone: 'warning' };
  }

  return { label: 'En proceso', tone: 'warning' };
}

export function buildRemuneracionesPanelLabel(aptitud: AptitudFicha): string {
  switch (aptitud) {
    case 'apta':
      return 'Apta para remuneraciones';
    case 'por_validar':
      return 'Pendiente de validación';
    case 'no_aplica':
      return 'No aplica a nómina (honorarios)';
    case 'no_apta':
      return 'No apta para remuneraciones';
  }
}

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

export function construirEtiquetaAccionPrincipalEvaluada(input: {
  pasoAltaAvanzada: number | null;
  puedeValidarRemuneraciones: boolean;
  aptitud: AptitudFicha;
  fichaCompleta: boolean;
  estadoLaboral: string;
}): string {
  if (input.pasoAltaAvanzada !== null) {
    return 'Continuar alta';
  }

  if (input.puedeValidarRemuneraciones) {
    return 'Validar para remuneraciones';
  }

  if (input.aptitud === 'apta' || (input.aptitud === 'no_aplica' && input.fichaCompleta)) {
    return 'Ver datos / Editar ficha';
  }

  return input.estadoLaboral === 'activo' ? 'Revisar pendientes' : 'Completar ficha';
}

export function construirEtiquetaAccionPanel(input: {
  faltantes: readonly FaltanteFichaEmpleado[];
  evaluacion: EvaluacionCompletitudEmpleado;
  etiquetaAccionPrincipalEvaluada: string;
}): string {
  const tab = resolveAccionPrincipalTab(input.faltantes, input.evaluacion);

  if (tab === 'pago' && input.faltantes.some((issue) => issue.claveBloque === 'pago')) {
    return 'Completar datos de pago';
  }

  return input.etiquetaAccionPrincipalEvaluada;
}

export function construirAyudaAccionPanel(etiquetaAccion: string): string {
  if (etiquetaAccion === 'Completar datos de pago') {
    return 'Complete los datos de pago para habilitar la ficha en nómina.';
  }

  return 'Continúe con el bloque que requiere atención.';
}

export function construirVisibilidadAccionPanel(input: {
  pasoAltaAvanzada: number | null;
  puedeValidarRemuneraciones: boolean;
  bloqueosCount: number;
  estadoLaboral: string;
}): boolean {
  return (
    input.pasoAltaAvanzada !== null
    || input.puedeValidarRemuneraciones
    || input.bloqueosCount > 0
    || input.estadoLaboral === 'activo'
  );
}

export interface BuildFichaEstadoPanelVmInput {
  evaluacion: EvaluacionCompletitudEmpleado;
  pasoAltaAvanzada: number | null;
  estadoFicha: string;
  estadoLaboral: string;
  aptoParaRemuneracionesRegistro: boolean;
  estadoTab: (idTab: ClaveTabFichaEmpleado) => EstadoTabFichaEmpleado;
  textoPendiente: (pendiente: PendienteFicha) => string;
}

export function buildFichaEstadoPanelVm(input: BuildFichaEstadoPanelVmInput): FichaEstadoPanelVm {
  const faltantes = buildFaltantesCriticosDedup({
    evaluacion: input.evaluacion,
    textoPendiente: input.textoPendiente,
  });

  const aptitud = resolverAptitudFicha({
    estado: input.estadoLaboral,
    estadoFicha: input.estadoFicha,
    pasoAltaAvanzada: input.pasoAltaAvanzada,
    aptoRegistrado: input.aptoParaRemuneracionesRegistro,
    completitud: input.evaluacion.completitud,
  });

  const puedeValidarRemuneraciones = construirPuedeValidarRemuneraciones({
    evaluacion: input.evaluacion,
    pasoAltaAvanzada: input.pasoAltaAvanzada,
    estadoLaboral: input.estadoLaboral,
    estadoFicha: input.estadoFicha,
    aptoParaRemuneracionesRegistro: input.aptoParaRemuneracionesRegistro,
  });

  const etiquetaAccionPrincipalEvaluada = construirEtiquetaAccionPrincipalEvaluada({
    pasoAltaAvanzada: input.pasoAltaAvanzada,
    puedeValidarRemuneraciones,
    aptitud,
    fichaCompleta: input.evaluacion.completitud.completa,
    estadoLaboral: input.estadoLaboral,
  });

  const etiquetaAccion = construirEtiquetaAccionPanel({
    faltantes,
    evaluacion: input.evaluacion,
    etiquetaAccionPrincipalEvaluada,
  });

  const visor = buildVisorEstadoFicha({
    evaluacion: input.evaluacion,
    pasoAltaAvanzada: input.pasoAltaAvanzada,
    estadoFicha: input.estadoFicha,
    estadoLaboral: input.estadoLaboral,
    aptitud,
  });

  const progress = buildFichaOperativeProgress(input.evaluacion);

  const estadoFichaValido = aptitud === 'apta';

  return {
    ...progress,
    visorLabel: visor.label,
    shellTone: visor.tone,
    remuneracionesLabel: buildRemuneracionesPanelLabel(aptitud),
    faltantes,
    motivoPrincipal: buildMotivoPrincipal({
      evaluacion: input.evaluacion,
      faltantes,
      aptoParaRemuneraciones: input.evaluacion.aptoParaRemuneraciones,
      estadoFichaValido,
    }),
    mostrarAccion: construirVisibilidadAccionPanel({
      pasoAltaAvanzada: input.pasoAltaAvanzada,
      puedeValidarRemuneraciones,
      bloqueosCount: input.evaluacion.bloqueos.length,
      estadoLaboral: input.estadoLaboral,
    }),
    puedeValidarRemuneraciones,
    etiquetaAccionPrincipalEvaluada,
    etiquetaAccion,
    ayudaAccion: construirAyudaAccionPanel(etiquetaAccion),
  };
}
