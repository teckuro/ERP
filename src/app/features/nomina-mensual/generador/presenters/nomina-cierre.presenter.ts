/** Qué falta para cerrar la nómina y qué corresponde hacer ahora. */

import { formatearPeriodo } from '../../../../shared/dominio/periodo';
import type { NominaPeriodo, ResumenValidacionNomina } from '../../models/nomina-periodo.models';
import { contar } from './nomina-pasos-vista.presenter';

export interface DatosCierre {
  nomina: NominaPeriodo;
  resumen: ResumenValidacionNomina;
  /** `null`: esta nómina no concilia anticipos ni pagos extraordinarios. */
  porConciliar: number | null;
  /** Personas con liquidación en la versión más reciente; `null` si no se han generado. */
  conLiquidacion: number | null;
}

export interface RequisitoCierre {
  id: string;
  titulo: string;
  cumplido: boolean;
  detalle: string;
}

export type AccionCierre = 'resolver' | 'conciliar' | 'validar' | 'aprobar' | 'liquidaciones';

const VALIDADAS: readonly string[] = ['validada', 'aprobada', 'liquidada', 'cerrada'];
const APROBADAS: readonly string[] = ['aprobada', 'liquidada', 'cerrada'];

function incidenciasPendientes({ resumen }: DatosCierre): {
  criticas: number;
  advertencias: number;
} {
  return {
    criticas: resumen.conIncidenciasCriticas ?? 0,
    advertencias: resumen.advertenciasPendientes ?? resumen.conAdvertencias ?? 0,
  };
}

function calculoGuardado({ nomina }: DatosCierre): boolean {
  const evidencia = nomina.evidenciaCalculo;
  return evidencia?.calculoVigente === true && evidencia.idCalculoPeriodo != null;
}

export function requisitosCierre(datos: DatosCierre): RequisitoCierre[] {
  const { nomina, resumen, porConciliar, conLiquidacion } = datos;
  const { criticas, advertencias } = incidenciasPendientes(datos);
  const sinIncidencias = criticas + advertencias === 0;
  const calculada = calculoGuardado(datos);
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
      cumplido: calculada,
      detalle: calculada
        ? `Versión ${nomina.evidenciaCalculo?.versionCalculo ?? 1}`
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
      cumplido: conLiquidacion !== null,
      detalle:
        conLiquidacion !== null
          ? contar(conLiquidacion, 'liquidación', 'liquidaciones')
          : aprobada
            ? 'Listas para generar'
            : 'Se habilita al aprobar',
    },
  );
  return requisitos;
}

/** Lo que corresponde hacer antes de cerrar. `null`: nada, o depende de otro paso. */
export function accionCierre(datos: DatosCierre): AccionCierre | null {
  const { nomina, porConciliar, conLiquidacion } = datos;
  if (nomina.estado === 'cerrada' || nomina.estado === 'anulada' || !calculoGuardado(datos)) {
    return null;
  }
  const { criticas, advertencias } = incidenciasPendientes(datos);
  if (nomina.estado === 'calculada' && criticas + advertencias > 0) return 'resolver';
  if ((porConciliar ?? 0) > 0) return 'conciliar';
  if (nomina.estado === 'calculada') return 'validar';
  if (nomina.estado === 'validada') return 'aprobar';
  return conLiquidacion === null && APROBADAS.includes(nomina.estado) ? 'liquidaciones' : null;
}
