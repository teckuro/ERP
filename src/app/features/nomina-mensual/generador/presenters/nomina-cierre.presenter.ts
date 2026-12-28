/** Qué falta para cerrar la nómina y qué corresponde hacer ahora. */

import { formatearPeriodo } from '../../../../shared/dominio/periodo';
import type {
  TrabajadorCalculoIdentidad,
  VerificacionCalculoServidor,
} from '../../models/calculo-servidor-verificacion.models';
import { formatearClp } from '../../../../shared/dominio/moneda';
import type { NominaPeriodo, ResumenValidacionNomina } from '../../models/nomina-periodo.models';
import {
  etapasPendientesCierre,
  type DestinoCierreNomina,
  type EtapaCierreNomina,
} from '../../rules/nomina-cierre-etapas.rules';
import { incidenciaCriticaPendiente } from '../../rules/nomina-validacion-incidencias.rules';
import { contar } from './nomina-pasos-vista.presenter';

export interface DatosCierre {
  nomina: NominaPeriodo;
  resumen: ResumenValidacionNomina;
  /** `null`: esta nómina no concilia anticipos ni pagos extraordinarios. */
  porConciliar: number | null;
  /** Personas con liquidación en la versión más reciente; `null` si no se han generado. */
  conLiquidacion: number | null;
  /** Montos que el servidor calcula distinto; `null` si coinciden o no se verificó. */
  diferencias?: DiferenciasCierre | null;
  /** Quienes quedan con líquido negativo: la nómina no se puede cerrar así (M6). */
  liquidosNegativos?: readonly string[];
}

export interface DiferenciasCierre {
  /** Personas con diferencias; puede superar a `filas`, que tiene un tope. */
  personas: number;
  filas: { idPersona: number; nombre: string; detalle: string; diferencia: string }[];
}

export interface RequisitoCierre {
  id: string;
  titulo: string;
  cumplido: boolean;
  detalle: string;
  /** Hay que revisarlo, pero no impide cerrar. */
  soloAviso?: boolean;
  /** No es un requisito previo: lo hace la misma acción de cerrar. */
  alCerrar?: boolean;
}

export type AccionCierre = 'resolver' | 'conciliar' | 'cerrar';

const VALIDADAS: readonly string[] = ['validada', 'aprobada', 'liquidada', 'cerrada'];
const APROBADAS: readonly string[] = ['aprobada', 'liquidada', 'cerrada'];
const LIQUIDADAS: readonly string[] = ['liquidada', 'cerrada'];

function incidenciasPendientes({ resumen }: DatosCierre): {
  criticas: number;
  advertencias: number;
} {
  return {
    // `conIncidenciasCriticas` cuenta personas: una crítica de la nómina completa no suma ahí.
    criticas: Math.max(
      resumen.conIncidenciasCriticas ?? 0,
      resumen.incidenciasCriticas.filter(incidenciaCriticaPendiente).length,
    ),
    advertencias: resumen.advertenciasPendientes ?? resumen.conAdvertencias ?? 0,
  };
}

/**
 * Tras reabrir y recalcular quedan liquidaciones del cálculo anterior: solo valen si la nómina
 * está liquidada, que es como queda al generarlas.
 */
function liquidacionesAlDia({ nomina, conLiquidacion }: DatosCierre): boolean {
  return conLiquidacion !== null && LIQUIDADAS.includes(nomina.estado);
}

function calculoGuardado({ nomina }: DatosCierre): boolean {
  const evidencia = nomina.evidenciaCalculo;
  return evidencia?.calculoVigente === true && evidencia.idCalculoPeriodo != null;
}

/** Solo cuenta si se verificó el cálculo vigente: uno anterior no dice nada de este. */
export function hayDiferenciasServidor(
  verificacion: VerificacionCalculoServidor | null,
  idCalculoVigente: number | null | undefined,
): verificacion is VerificacionCalculoServidor {
  return (
    !!verificacion &&
    idCalculoVigente != null &&
    verificacion.idCalculoPeriodo === idCalculoVigente &&
    !verificacion.coincide
  );
}

/** Cuánto cambia el líquido de cada persona según el servidor. */
export function presentarDiferenciasCierre(
  { diferencias, trabajadoresConDiferencia }: VerificacionCalculoServidor,
  identidades: readonly TrabajadorCalculoIdentidad[],
): DiferenciasCierre {
  const nombres = new Map(identidades.map((t) => [t.idPersona, t.nombre]));
  const ids = [...new Set(diferencias.map((d) => d.idPersona))];
  return {
    personas: Math.max(trabajadoresConDiferencia, ids.length),
    filas: ids.map((idPersona) => {
      const liquido = diferencias.find(
        (d) => d.idPersona === idPersona && d.campo === 'liquidoAPago',
      );
      const nombre = nombres.get(idPersona) || `Trabajador ${idPersona}`;
      if (typeof liquido?.guardado !== 'number' || typeof liquido.servidor !== 'number') {
        return { idPersona, nombre, detalle: 'Cambian otros datos del cálculo', diferencia: '' };
      }
      const delta = liquido.servidor - liquido.guardado;
      return {
        idPersona,
        nombre,
        detalle: `Líquido ${formatearClp(liquido.guardado)}, el servidor obtiene ${formatearClp(liquido.servidor)}`,
        diferencia: `${delta > 0 ? '+' : '-'}${formatearClp(Math.abs(delta))}`,
      };
    }),
  };
}

/** Cómo se corrige, según si la nómina ya se aprobó. */
export function textoDiferenciasCierre(estado: NominaPeriodo['estado']): string {
  const rehacer =
    'recalcule y genere las liquidaciones otra vez. Lo que ya se pagó se descuenta en Pagos.';
  switch (estado) {
    case 'cerrada':
      return `Para corregirlos, reabra la nómina, ${rehacer}`;
    // Con liquidaciones, la nómina solo admite cambios después de cerrarla y reabrirla.
    case 'liquidada':
      return `Para corregirlos, cierre la nómina, reábrala, ${rehacer}`;
    case 'aprobada':
      return 'Vuelva a confirmar la Dotación y recalcule antes de generar las liquidaciones.';
    default:
      return 'Vuelva al paso Cálculo y recalcule antes de cerrar.';
  }
}

const MAX_NOMBRES_LIQUIDO = 3;

function textoLiquidosNegativos(nombres: readonly string[]): string {
  const visibles = nombres.slice(0, MAX_NOMBRES_LIQUIDO).join(', ');
  const resto = nombres.length - MAX_NOMBRES_LIQUIDO;
  return `Los descuentos superan los haberes de ${visibles}${resto > 0 ? ` y ${resto} más` : ''}. Redúzcalos y recalcule`;
}

export function requisitosCierre(datos: DatosCierre): RequisitoCierre[] {
  const { nomina, resumen, porConciliar, conLiquidacion, diferencias } = datos;
  const { criticas, advertencias } = incidenciasPendientes(datos);
  const sinIncidencias = criticas + advertencias === 0;
  const calculada = calculoGuardado(datos);
  const alDia = liquidacionesAlDia(datos);
  const aprobada = APROBADAS.includes(nomina.estado);
  const mes = formatearPeriodo(nomina.periodo).split(' ')[0].toLowerCase();
  const personas = nomina.trabajadorIds.length;

  const requisitos: RequisitoCierre[] = [
    {
      id: 'parametros',
      titulo: 'Parámetros guardados',
      cumplido: nomina.estado !== 'borrador',
      detalle:
        nomina.estado === 'borrador' ? `Falta confirmarlos para ${mes}` : `Confirmados para ${mes}`,
    },
    {
      id: 'dotacion',
      titulo: 'Dotación lista',
      cumplido: personas > 0,
      detalle:
        personas > 0
          ? `${contar(personas, 'trabajador', 'trabajadores')} en la nómina`
          : 'La nómina no tiene trabajadores',
    },
    {
      id: 'movimientos',
      titulo: 'Movimientos aplicados',
      cumplido: !['borrador', 'dotacion_generada'].includes(nomina.estado),
      detalle: ['borrador', 'dotacion_generada'].includes(nomina.estado)
        ? 'Falta confirmarlos en Movimientos'
        : 'Recurrentes y manuales registrados',
    },
    {
      id: 'calculo',
      titulo: 'Cálculo vigente',
      cumplido: calculada && !diferencias,
      soloAviso: calculada && !!diferencias,
      detalle: calculada
        ? diferencias
          ? `El servidor obtuvo otros montos en ${contar(diferencias.personas, 'persona', 'personas')}`
          : `Versión ${nomina.evidenciaCalculo?.versionCalculo ?? 1}`
        : nomina.evidenciaCalculo?.versionCalculo
          ? 'Recalcule para aplicar los cambios'
          : 'Falta calcular la nómina',
    },
    {
      id: 'incidencias',
      titulo: 'Incidencias resueltas',
      cumplido:
        criticas === 0 &&
        (VALIDADAS.includes(nomina.estado) || (resumen.puedeValidar === true && sinIncidencias)),
      detalle: sinIncidencias
        ? 'Sin pendientes'
        : `${[
            criticas > 0 && contar(criticas, 'crítica', 'críticas'),
            advertencias > 0 && contar(advertencias, 'advertencia', 'advertencias'),
          ]
            .filter(Boolean)
            .join(' y ')} por resolver`,
    },
  ];

  if (datos.liquidosNegativos?.length) {
    requisitos.push({
      id: 'liquidos',
      titulo: 'Líquidos sin montos negativos',
      cumplido: false,
      detalle: textoLiquidosNegativos(datos.liquidosNegativos),
    });
  }

  if (porConciliar !== null) {
    requisitos.push({
      id: 'conciliacion',
      titulo: 'Nóminas del mes conciliadas',
      cumplido: porConciliar === 0,
      detalle:
        porConciliar === 0
          ? 'No quedan pagos del mes por descontar'
          : `${contar(porConciliar, 'pago del mes', 'pagos del mes')} por descontar`,
    });
  }

  requisitos.push(
    {
      id: 'aprobacion',
      titulo: 'Aprobación registrada',
      cumplido: aprobada,
      alCerrar: !aprobada,
      detalle: aprobada ? 'Aprobada' : 'Queda a nombre de quien cierra',
    },
    {
      id: 'liquidaciones',
      titulo: 'Liquidaciones generadas',
      cumplido: alDia,
      alCerrar: !alDia,
      detalle: alDia
        ? contar(conLiquidacion ?? 0, 'liquidación', 'liquidaciones')
        : conLiquidacion !== null
          ? 'Las que hay son del cálculo anterior: se generan de nuevo'
          : 'Se genera una por persona',
    },
  );
  return requisitos;
}

/** Cuántas observaciones hay que decidir antes de cerrar. */
export function observacionesPendientes(datos: DatosCierre): number {
  const { criticas, advertencias } = incidenciasPendientes(datos);
  return criticas + advertencias;
}

/** Lo que corresponde hacer ahora. `null`: nada, o depende de otro paso. */
export function accionCierre(datos: DatosCierre): AccionCierre | null {
  const { nomina, porConciliar } = datos;
  if (nomina.estado === 'cerrada' || nomina.estado === 'anulada' || !calculoGuardado(datos)) {
    return null;
  }
  if (!etapasPendientesCierre(nomina.estado, 'cerrada')) return null;
  // El servidor exige las advertencias decididas al validar, y las críticas también al cerrar.
  const { criticas } = incidenciasPendientes(datos);
  const porValidar = nomina.estado === 'calculada' && observacionesPendientes(datos) > 0;
  if (criticas > 0 || porValidar) return 'resolver';
  return (porConciliar ?? 0) > 0 ? 'conciliar' : 'cerrar';
}

export interface ConfirmacionCierre {
  /** También es la etiqueta del botón. */
  titulo: string;
  mensaje: string;
  /** Lo que hace la acción, en orden. */
  pasos: string[];
  consecuencia: string;
}

/** Lo que se confirma una sola vez, según lo que falte y hasta dónde llega quien confirma. */
export function confirmacionCierre(
  { nomina, diferencias }: DatosCierre,
  destino: DestinoCierreNomina,
): ConfirmacionCierre {
  const etapas = etapasPendientesCierre(nomina.estado, destino) ?? [];
  const personas = nomina.trabajadorIds.length;
  const cierra = destino === 'cerrada';
  const aviso = diferencias
    ? `El servidor obtuvo otros montos en ${contar(diferencias.personas, 'persona', 'personas')}. Revíselos antes de seguir. `
    : '';
  const pasos: Partial<Record<EtapaCierreNomina, string>> = {
    aprobar: 'Se aprueba el cálculo a su nombre.',
    liquidaciones: 'Se generan las liquidaciones de todas las personas.',
    cerrar: 'La nómina queda bloqueada.',
  };
  return {
    titulo: cierra
      ? 'Cerrar nómina'
      : etapas.includes('aprobar')
        ? 'Aprobar y generar liquidaciones'
        : 'Generar liquidaciones',
    mensaje: `${aviso}${formatearPeriodo(nomina.periodo)}: líquido por ${formatearClp(nomina.totalLiquido)} a ${contar(personas, 'persona', 'personas')}.`,
    pasos: etapas.flatMap((etapa) => pasos[etapa] ?? []),
    consecuencia: cierra
      ? 'Para cambiar algo después deberá rectificarla o reabrirla.'
      : 'La cierra alguien de administración de remuneraciones.',
  };
}

const EN_CURSO: Record<EtapaCierreNomina, string> = {
  validar: 'Validando la nómina…',
  aprobar: 'Aprobando la nómina…',
  liquidaciones: 'Generando las liquidaciones…',
  cerrar: 'Cerrando la nómina…',
};
const ACCION_FALLIDA: Record<EtapaCierreNomina, string> = {
  validar: 'validar la nómina',
  aprobar: 'aprobar la nómina',
  liquidaciones: 'generar las liquidaciones',
  cerrar: 'cerrar la nómina',
};

export const textoEtapaEnCurso = (etapa: EtapaCierreNomina): string => EN_CURSO[etapa];
export const accionEtapaFallida = (etapa: EtapaCierreNomina | null): string =>
  ACCION_FALLIDA[etapa ?? 'cerrar'];

/** Qué alcanzó a quedar hecho cuando el cierre se detuvo a medio camino. */
export function textoCierreInterrumpido(
  inicial: NominaPeriodo['estado'],
  actual: NominaPeriodo['estado'],
  boton: string,
): string {
  if (inicial === actual) return '';
  const hecho: Partial<Record<NominaPeriodo['estado'], string>> = {
    validada: 'validada',
    aprobada: 'aprobada, sin liquidaciones nuevas',
    liquidada: 'aprobada y con sus liquidaciones generadas, pero sin cerrar',
  };
  return hecho[actual]
    ? ` La nómina quedó ${hecho[actual]}. Al presionar «${boton}» sigue desde ahí.`
    : '';
}
