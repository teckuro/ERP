import { formatearPeriodo } from '../../../shared/dominio/periodo';
import type { NominaPeriodoResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import { nominasAnterioresAbiertas } from '../../nomina-mensual/rules/nomina-creacion-ui.rules';
import type { AvanceMes, IdEtapaMes } from '../../proceso-mes/models/avance-mes.model';
import type { ResumenAtencionItem } from './resumen-operativo.rules';

export interface PendienteHoy {
  id: string;
  titulo: string;
  modulo: string;
  detalle: string;
  ruta: string;
  queryParams?: Record<string, string>;
}

const MODULO_ETAPA: Record<IdEtapaMes, string> = {
  parametros: 'Parámetros',
  movimientos: 'Movimientos',
  nomina: 'Nóminas',
  liquidaciones: 'Liquidaciones',
  pagos: 'Pagos',
  declaraciones: 'Declaraciones',
};

/**
 * Lista «Pendiente hoy»: las etapas del mes que se pueden trabajar ahora, con el mismo estado
 * de la franja. Movimientos y licencias van aparte, porque se resuelven en pantallas distintas;
 * las fichas no son una etapa, pero frenan la nómina.
 */
export function construirPendientesHoy(
  avance: AvanceMes,
  atencion: readonly ResumenAtencionItem[],
): PendienteHoy[] {
  const deAtencion = (id: string, modulo: string): PendienteHoy[] =>
    atencion
      .filter((item) => item.id === id)
      .map(({ titulo, detalle, ruta }) => {
        const [pantalla, query] = ruta.split('?');
        return {
          id,
          titulo,
          modulo,
          detalle,
          ruta: pantalla,
          ...(query && { queryParams: Object.fromEntries(new URLSearchParams(query)) }),
        };
      });

  const enOrden = [
    ...avance.etapas.filter((etapa) => !etapa.alFinal),
    ...avance.etapas.filter((etapa) => etapa.alFinal),
  ];
  return enOrden.flatMap((etapa): PendienteHoy[] => {
    if (etapa.id === 'movimientos') {
      return [
        ...deAtencion('fichas', 'Empleados'),
        ...deAtencion('movimientos', 'Movimientos'),
        ...deAtencion('licencias', 'Licencias médicas'),
      ];
    }
    const propia: PendienteHoy[] =
      etapa.estado === 'pendiente' && !etapa.dependeDeOtra
        ? [
            {
              id: etapa.id,
              titulo: etapa.titulo,
              modulo: MODULO_ETAPA[etapa.id],
              detalle: etapa.detalle,
              ruta: etapa.ruta,
              queryParams: etapa.queryParams,
            },
          ]
        : [];
    // La nómina del mes ya cuenta sus errores; esto cubre los de otras nóminas del período.
    return etapa.id === 'nomina' && propia.length === 0
      ? deAtencion('nominas-criticas', 'Nóminas')
      : propia;
  });
}

/** Nóminas de meses anteriores sin cerrar: siguen pendientes aunque se trabaje otro mes. */
export function pendientesMesesAnteriores(
  nominas: readonly NominaPeriodoResumen[],
  periodoYm: string,
): PendienteHoy[] {
  return nominasAnterioresAbiertas(nominas, periodoYm, '').map((nomina) => {
    const mes = formatearPeriodo(nomina.periodo).toLowerCase();
    return {
      id: `anterior-${nomina.id}`,
      titulo:
        nomina.naturaleza === 'rectificacion'
          ? `Cerrar la rectificación de ${mes}`
          : `Cerrar la nómina de ${mes}`,
      modulo: 'Nóminas',
      detalle: 'Es de un mes anterior y sigue sin cerrar.',
      ruta: `/remuneraciones/nominas/${nomina.id}`,
    };
  });
}
