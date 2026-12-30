import { formatearPeriodo } from '../../../shared/dominio/periodo';
import type { NominaPeriodoResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import { nominasAnterioresAbiertas } from '../../nomina-mensual/rules/nomina-creacion-ui.rules';
import type { AvanceMes, IdEtapaMes } from '../../proceso-mes/models/avance-mes.model';
import type { Vencimiento } from '../../vencimientos/models/vencimiento.model';
import type { ResumenAtencionItem } from './resumen-operativo.rules';

export interface PendienteHoy {
  id: string;
  titulo: string;
  modulo: string;
  /** Cuántos hay, si son varios del mismo tipo. */
  cantidad?: number;
  /** Cada uno por separado, para abrirlo directo. */
  partes?: readonly { etiqueta: string; nombre: string; ruta: string }[];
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
 * Lista «Pendiente hoy»: las etapas del mes que se pueden trabajar ahora, con su estado
 * del avance. Movimientos y licencias van aparte, porque se resuelven en pantallas distintas;
 * las fichas no son una etapa, pero frenan la nómina.
 */
export function construirPendientesHoy(
  avance: AvanceMes,
  atencion: readonly ResumenAtencionItem[],
): PendienteHoy[] {
  const deAtencion = (id: string, modulo: string): PendienteHoy[] =>
    atencion
      .filter((item) => item.id === id)
      .map(({ titulo, detalle, ruta, cantidad }) => {
        const [pantalla, query] = ruta.split('?');
        return {
          id,
          titulo,
          modulo,
          ...(cantidad && { cantidad }),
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

/**
 * Nóminas de meses anteriores sin cerrar: siguen pendientes aunque se trabaje otro mes. Si son
 * varias van en una sola línea, con un enlace por mes.
 */
export function pendientesMesesAnteriores(
  nominas: readonly NominaPeriodoResumen[],
  periodoYm: string,
): PendienteHoy[] {
  const abiertas = nominasAnterioresAbiertas(nominas, periodoYm, '').map((nomina) => {
    const mes = formatearPeriodo(nomina.periodo).toLowerCase();
    const rectificacion = nomina.naturaleza === 'rectificacion';
    return {
      id: `anterior-${nomina.id}`,
      titulo: rectificacion ? `Cerrar la rectificación de ${mes}` : `Cerrar la nómina de ${mes}`,
      // Con el año solo si no es el del mes que se trabaja.
      etiqueta:
        (nomina.periodo.slice(0, 4) === periodoYm.slice(0, 4) ? mes.split(' ')[0] : mes) +
        (rectificacion ? ' (rectificación)' : ''),
      ruta: `/remuneraciones/nominas/${nomina.id}`,
    };
  });
  if (abiertas.length > 1) {
    return [
      {
        id: 'anteriores',
        titulo: 'Nóminas sin cerrar',
        modulo: 'Nóminas',
        cantidad: abiertas.length,
        detalle: 'Son de meses anteriores.',
        ruta: '/remuneraciones/nominas',
        partes: abiertas.map(({ etiqueta, titulo, ruta }) => ({ etiqueta, nombre: titulo, ruta })),
      },
    ];
  }
  return abiertas.map(({ id, titulo, ruta }) => ({
    id,
    titulo,
    modulo: 'Nóminas',
    detalle: 'Es de un mes anterior y sigue sin cerrar.',
    ruta,
  }));
}

/** Una sola línea por todo lo vencido: el detalle está en Vencimientos. */
export function pendienteVencidos(vencimientos: readonly Vencimiento[]): PendienteHoy[] {
  // Llegan del más antiguo al más lejano.
  const vencidos = vencimientos.filter((item) => item.estado === 'vencido');
  if (!vencidos.length) return [];
  return [
    {
      id: 'vencidos',
      titulo: vencidos.length === 1 ? 'Plazo vencido' : 'Plazos vencidos',
      modulo: 'Vencimientos',
      cantidad: vencidos.length,
      detalle: `El más antiguo: ${vencidos[0].titulo.charAt(0).toLowerCase()}${vencidos[0].titulo.slice(1)}.`,
      ruta: '/vencimientos',
    },
  ];
}
