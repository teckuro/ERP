import type { NominaPeriodoResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import {
  obtenerEtiquetaBrevePaso,
  pasoSegunEstadoNomina,
} from '../../nomina-mensual/generador/containers/nomina-mensual-v2-container/facade/nomina-mensual-v2-navegacion';

/**
 * G1 · Checklist del mes: qué falta para cerrar el período activo.
 *
 * Siete pasos en el orden real del trabajo. Cada uno dice su estado, una línea
 * de detalle y adónde ir. Las reglas son puras: el container solo entrega los
 * datos ya cargados (`null` = no se pudo cargar).
 */

export type EstadoPasoChecklist = 'listo' | 'pendiente' | 'revisar' | 'bloqueado' | 'sin-datos';

export type IdPasoChecklist =
  | 'parametros'
  | 'fichas'
  | 'movimientos'
  | 'nomina'
  | 'liquidaciones'
  | 'declaraciones'
  | 'cierre';

export interface PasoChecklistMes {
  id: IdPasoChecklist;
  titulo: string;
  estado: EstadoPasoChecklist;
  detalle: string;
  ruta: string;
  queryParams?: Record<string, string>;
  /** Texto del botón cuando el paso es el siguiente a resolver. */
  accion: string;
}

export interface ChecklistMes {
  pasos: PasoChecklistMes[];
  listos: number;
  total: number;
  /** Primer paso que se puede trabajar ahora (pendiente o por revisar). */
  siguiente: PasoChecklistMes | null;
  /** Nómina que sigue el checklist (la mensual del período). */
  nomina: NominaPeriodoResumen | null;
}

export interface EntradaChecklistMes {
  periodoYm: string;
  etiquetaMes: string;
  nominas: readonly NominaPeriodoResumen[] | null;
  /** `null` si no cargó. `periodo` es el del registro vigente (puede ser anterior). */
  parametros: { periodo: string; faltantes: string[] } | null;
  empleados: { activos: number; aptos: number; incompletas: number } | null;
  licenciasPendientes: number | null;
  movimientosRevision: number | null;
  /**
   * Descargas de LRE y Previred para la liquidación del período. `null` si no
   * aplica todavía o no se pudo consultar.
   */
  declaraciones: { lre: boolean; previred: boolean } | null;
}

const ESTADOS_APROBADA = new Set(['aprobada', 'liquidada', 'cerrada']);
const ESTADOS_LIQUIDADA = new Set(['liquidada', 'cerrada']);

/**
 * Nómina que sigue el checklist: la mensual ordinaria del período que no esté
 * anulada. Si no hay mensual, la primera vigente.
 */
export function nominaPrincipalDelMes(
  nominas: readonly NominaPeriodoResumen[],
  periodoYm: string,
): NominaPeriodoResumen | null {
  const vigentes = nominas.filter((n) => n.periodo === periodoYm && n.estado !== 'anulada');
  return (
    vigentes.find((n) => n.tipo === 'mensual' && n.naturaleza === 'liquidacion_legal')
    ?? vigentes.find((n) => n.tipo === 'mensual')
    ?? vigentes[0]
    ?? null
  );
}

/**
 * Licencias pendientes que tocan el mes: inicio hasta fin de mes y término
 * desde el primer día. Sin fecha de inicio se cuentan (no se puede descartar).
 */
export function contarLicenciasDelPeriodo(
  licencias: readonly { fechaInicio: string | null; fechaTermino: string | null }[],
  periodoYm: string,
): number {
  const inicioMes = `${periodoYm}-01`;
  const finMes = `${periodoYm}-31`;
  return licencias.filter((l) => {
    if (!l.fechaInicio) return true;
    const inicio = l.fechaInicio.slice(0, 10);
    const termino = (l.fechaTermino ?? l.fechaInicio).slice(0, 10);
    return inicio <= finMes && termino >= inicioMes;
  }).length;
}

function plural(n: number, singular: string, pluralTexto = `${singular}s`): string {
  return `${n} ${n === 1 ? singular : pluralTexto}`;
}

function rutaNomina(nomina: NominaPeriodoResumen): string {
  return `/remuneraciones/nominas/${nomina.id}`;
}

function pasoParametros(e: EntradaChecklistMes): PasoChecklistMes {
  const base = { id: 'parametros' as const, titulo: 'Parámetros del mes', ruta: '/parametros' };
  if (!e.parametros) {
    return { ...base, estado: 'sin-datos', detalle: 'No se pudieron consultar los parámetros.', accion: 'Revisar parámetros' };
  }
  if (e.parametros.periodo !== e.periodoYm) {
    return {
      ...base,
      estado: 'pendiente',
      detalle: `No hay parámetros cargados para ${e.etiquetaMes}.`,
      accion: 'Cargar parámetros',
    };
  }
  if (e.parametros.faltantes.length > 0) {
    return {
      ...base,
      estado: 'pendiente',
      detalle: `Faltan ${e.parametros.faltantes.join(', ')}.`,
      accion: 'Completar parámetros',
    };
  }
  return { ...base, estado: 'listo', detalle: 'UF, UTM, UTA y sueldo mínimo cargados.', accion: 'Ver parámetros' };
}

function pasoFichas(e: EntradaChecklistMes): PasoChecklistMes {
  const base = { id: 'fichas' as const, titulo: 'Fichas aptas', ruta: '/empleados' };
  if (!e.empleados) {
    return { ...base, estado: 'sin-datos', detalle: 'No se pudieron consultar las fichas.', accion: 'Revisar fichas' };
  }
  const { activos, aptos, incompletas } = e.empleados;
  if (activos === 0) {
    return { ...base, estado: 'pendiente', detalle: 'No hay trabajadores activos en el período.', accion: 'Ver empleados' };
  }
  if (incompletas > 0) {
    return {
      ...base,
      estado: 'revisar',
      detalle: `${plural(incompletas, 'ficha incompleta', 'fichas incompletas')}. La nómina sigue con ${plural(aptos, 'apta', 'aptas')}.`,
      ruta: '/empleados',
      queryParams: { filtro: 'incompletas' },
      accion: 'Completar fichas',
    };
  }
  return { ...base, estado: 'listo', detalle: `${plural(aptos, 'ficha apta', 'fichas aptas')} de ${activos}.`, accion: 'Ver empleados' };
}

function pasoMovimientos(e: EntradaChecklistMes): PasoChecklistMes {
  const base = { id: 'movimientos' as const, titulo: 'Movimientos y licencias' };
  if (e.movimientosRevision == null || e.licenciasPendientes == null) {
    return {
      ...base,
      estado: 'sin-datos',
      detalle: 'No se pudieron consultar movimientos o licencias.',
      ruta: '/remuneraciones/novedades-mensuales',
      accion: 'Revisar movimientos',
    };
  }
  const partes: string[] = [];
  if (e.movimientosRevision > 0) {
    partes.push(`${plural(e.movimientosRevision, 'movimiento')} por aprobar`);
  }
  if (e.licenciasPendientes > 0) {
    partes.push(`${plural(e.licenciasPendientes, 'licencia')} por revisar`);
  }
  if (partes.length === 0) {
    return {
      ...base,
      estado: 'listo',
      detalle: 'Sin movimientos ni licencias por revisar.',
      ruta: '/remuneraciones/novedades-mensuales',
      accion: 'Ver movimientos',
    };
  }
  const soloLicencias = e.movimientosRevision === 0;
  return {
    ...base,
    estado: 'pendiente',
    detalle: `${partes.join(' y ')}.`,
    ruta: soloLicencias ? '/licencias-medicas' : '/remuneraciones/novedades-mensuales',
    accion: soloLicencias ? 'Revisar licencias' : 'Revisar movimientos',
  };
}

function pasoNomina(e: EntradaChecklistMes, nomina: NominaPeriodoResumen | null): PasoChecklistMes {
  const base = { id: 'nomina' as const, titulo: 'Nómina' };
  if (e.nominas == null) {
    return { ...base, estado: 'sin-datos', detalle: 'No se pudieron consultar las nóminas.', ruta: '/remuneraciones/nominas', accion: 'Ver nóminas' };
  }
  if (!nomina) {
    return {
      ...base,
      estado: 'pendiente',
      detalle: `Aún no existe la nómina de ${e.etiquetaMes}.`,
      ruta: '/remuneraciones/nominas',
      queryParams: { nueva: '1' },
      accion: `Crear nómina de ${e.etiquetaMes}`,
    };
  }
  if (ESTADOS_APROBADA.has(nomina.estado)) {
    return {
      ...base,
      estado: 'listo',
      detalle: `Aprobada · ${plural(nomina.totalTrabajadores, 'trabajador', 'trabajadores')}.`,
      ruta: rutaNomina(nomina),
      accion: 'Ver nómina',
    };
  }
  const paso = pasoSegunEstadoNomina(nomina.estado, nomina.maximoPasoCompletado);
  const etiquetaPaso = paso ? obtenerEtiquetaBrevePaso(paso) : 'Parámetros';
  if (nomina.totalIncidenciasCriticas > 0) {
    return {
      ...base,
      estado: 'revisar',
      detalle: `${plural(nomina.totalIncidenciasCriticas, 'incidencia crítica', 'incidencias críticas')} por resolver.`,
      ruta: rutaNomina(nomina),
      accion: `Continuar en ${etiquetaPaso}`,
    };
  }
  const detalle =
    nomina.estado === 'calculada' || nomina.estado === 'validada'
      ? 'Calculada. Falta validarla y aprobarla en Cierre.'
      : `En curso. Sigue el paso ${etiquetaPaso}.`;
  return { ...base, estado: 'pendiente', detalle, ruta: rutaNomina(nomina), accion: `Continuar en ${etiquetaPaso}` };
}

function pasoLiquidaciones(nomina: NominaPeriodoResumen | null): PasoChecklistMes {
  const base = { id: 'liquidaciones' as const, titulo: 'Liquidaciones' };
  if (nomina && ESTADOS_LIQUIDADA.has(nomina.estado)) {
    return {
      ...base,
      estado: 'listo',
      detalle: 'Liquidaciones generadas.',
      ruta: '/remuneraciones/liquidaciones',
      accion: 'Ver liquidaciones',
    };
  }
  if (nomina?.estado === 'aprobada') {
    return {
      ...base,
      estado: 'pendiente',
      detalle: 'Genere las liquidaciones en el paso Cierre de la nómina.',
      ruta: rutaNomina(nomina),
      accion: 'Generar liquidaciones',
    };
  }
  return {
    ...base,
    estado: 'bloqueado',
    detalle: 'Se habilita al aprobar la nómina.',
    ruta: '/remuneraciones/liquidaciones',
    accion: 'Ver liquidaciones',
  };
}

function pasoDeclaraciones(e: EntradaChecklistMes, nomina: NominaPeriodoResumen | null): PasoChecklistMes {
  const base = { id: 'declaraciones' as const, titulo: 'LRE y Previred' };
  if (!nomina || !ESTADOS_LIQUIDADA.has(nomina.estado)) {
    return {
      ...base,
      estado: 'bloqueado',
      detalle: 'Se habilita al generar las liquidaciones.',
      ruta: '/remuneraciones/lre',
      accion: 'Ver LRE',
    };
  }
  if (!e.declaraciones) {
    return {
      ...base,
      estado: 'sin-datos',
      detalle: 'No se pudo consultar si se descargaron.',
      ruta: '/remuneraciones/lre',
      accion: 'Ver LRE',
    };
  }
  const { lre, previred } = e.declaraciones;
  if (lre && previred) {
    return { ...base, estado: 'listo', detalle: 'LRE y Previred descargados.', ruta: '/remuneraciones/lre', accion: 'Ver LRE' };
  }
  if (!lre && !previred) {
    return {
      ...base,
      estado: 'pendiente',
      detalle: 'Falta descargar el LRE y el archivo Previred.',
      ruta: '/remuneraciones/lre',
      accion: 'Descargar LRE',
    };
  }
  return lre
    ? { ...base, estado: 'pendiente', detalle: 'LRE descargado. Falta el archivo Previred.', ruta: '/remuneraciones/previred', accion: 'Descargar Previred' }
    : { ...base, estado: 'pendiente', detalle: 'Previred descargado. Falta el LRE.', ruta: '/remuneraciones/lre', accion: 'Descargar LRE' };
}

function pasoCierre(nomina: NominaPeriodoResumen | null): PasoChecklistMes {
  const base = { id: 'cierre' as const, titulo: 'Cierre del mes' };
  if (nomina?.estado === 'cerrada') {
    return { ...base, estado: 'listo', detalle: 'Nómina cerrada.', ruta: rutaNomina(nomina), accion: 'Ver nómina' };
  }
  if (nomina?.estado === 'liquidada') {
    return {
      ...base,
      estado: 'pendiente',
      detalle: 'Cierre la nómina para dejar el mes terminado.',
      ruta: rutaNomina(nomina),
      accion: 'Cerrar nómina',
    };
  }
  return {
    ...base,
    estado: 'bloqueado',
    detalle: 'Se habilita al generar las liquidaciones.',
    ruta: nomina ? rutaNomina(nomina) : '/remuneraciones/nominas',
    accion: 'Ver nómina',
  };
}

export function construirChecklistMes(e: EntradaChecklistMes): ChecklistMes {
  const nomina = e.nominas ? nominaPrincipalDelMes(e.nominas, e.periodoYm) : null;
  const pasos = [
    pasoParametros(e),
    pasoFichas(e),
    pasoMovimientos(e),
    pasoNomina(e, nomina),
    pasoLiquidaciones(nomina),
    pasoDeclaraciones(e, nomina),
    pasoCierre(nomina),
  ];
  const listos = pasos.filter((p) => p.estado === 'listo').length;
  const siguiente =
    pasos.find((p) => p.estado === 'pendiente')
    ?? pasos.find((p) => p.estado === 'revisar' || p.estado === 'sin-datos')
    ?? null;
  return { pasos, listos, total: pasos.length, siguiente, nomina };
}

export function etiquetaEstadoPasoChecklist(estado: EstadoPasoChecklist): string {
  switch (estado) {
    case 'listo':
      return 'Listo';
    case 'pendiente':
      return 'Pendiente';
    case 'revisar':
      return 'Revisar';
    case 'bloqueado':
      return 'Bloqueado';
    case 'sin-datos':
      return 'Sin datos';
  }
}
