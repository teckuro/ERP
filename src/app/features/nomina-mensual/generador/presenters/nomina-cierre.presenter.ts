/** Qué falta para cerrar la nómina y qué corresponde hacer ahora. */

import { formatearPeriodo } from '../../../../shared/dominio/periodo';
import type {
  TrabajadorCalculoIdentidad,
  VerificacionCalculoServidor,
} from '../../models/calculo-servidor-verificacion.models';
import { formatearClp } from '../../../../shared/dominio/moneda';
import type { NominaPeriodo, ResumenValidacionNomina } from '../../models/nomina-periodo.models';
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
}

export type AccionCierre = 'resolver' | 'conciliar' | 'validar' | 'aprobar' | 'liquidaciones';

const VALIDADAS: readonly string[] = ['validada', 'aprobada', 'liquidada', 'cerrada'];
const APROBADAS: readonly string[] = ['aprobada', 'liquidada', 'cerrada'];
const LIQUIDADAS: readonly string[] = ['liquidada', 'cerrada'];

function incidenciasPendientes({ resumen }: DatosCierre): {
  criticas: number;
  advertencias: number;
} {
  return {
    criticas: resumen.conIncidenciasCriticas ?? 0,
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
      return 'Vuelva al paso Cálculo y recalcule antes de aprobar.';
  }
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
        VALIDADAS.includes(nomina.estado) || (resumen.puedeValidar === true && sinIncidencias),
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
      detalle: aprobada
        ? 'Aprobada'
        : nomina.estado === 'validada'
          ? 'Lista para aprobar'
          : 'Se habilita al validar',
    },
    {
      id: 'liquidaciones',
      titulo: 'Liquidaciones generadas',
      cumplido: alDia,
      detalle: alDia
        ? contar(conLiquidacion ?? 0, 'liquidación', 'liquidaciones')
        : !aprobada
          ? 'Se habilita al aprobar'
          : conLiquidacion !== null
            ? 'Las que hay son del cálculo anterior'
            : 'Listas para generar',
    },
  );
  return requisitos;
}

/** Lo que corresponde hacer antes de cerrar. `null`: nada, o depende de otro paso. */
export function accionCierre(datos: DatosCierre): AccionCierre | null {
  const { nomina, porConciliar } = datos;
  if (nomina.estado === 'cerrada' || nomina.estado === 'anulada' || !calculoGuardado(datos)) {
    return null;
  }
  const { criticas, advertencias } = incidenciasPendientes(datos);
  if (nomina.estado === 'calculada' && criticas + advertencias > 0) return 'resolver';
  if ((porConciliar ?? 0) > 0) return 'conciliar';
  if (nomina.estado === 'calculada') return 'validar';
  if (nomina.estado === 'validada') return 'aprobar';
  return !liquidacionesAlDia(datos) && APROBADAS.includes(nomina.estado) ? 'liquidaciones' : null;
}
