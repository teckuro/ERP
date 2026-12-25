import { formatearPeriodo } from '../../../shared/dominio/periodo';
import type { NominaPeriodoResumen } from '../../nomina-mensual/models/nomina-periodo.models';
import { nominasAnterioresAbiertas } from '../../nomina-mensual/rules/nomina-creacion-ui.rules';
import type {
  ChecklistMes,
  EstadoPasoChecklist,
  IdPasoChecklist,
} from './resumen-checklist-mes.rules';
import type { ResumenAtencionItem } from './resumen-operativo.rules';

export interface PendienteHoy {
  id: string;
  titulo: string;
  modulo: string;
  detalle: string;
  ruta: string;
  queryParams?: Record<string, string>;
}

export interface PasoRecorridoMes {
  id: IdPasoChecklist;
  label: string;
  estado: 'listo' | 'actual' | 'pendiente';
  /** Línea bajo el nombre: dónde está o por qué hay que mirarlo. */
  nota: string;
  detalle: string;
  ruta: string;
  queryParams?: Record<string, string>;
}

const MODULO_PASO: Record<IdPasoChecklist, string> = {
  parametros: 'Parámetros',
  fichas: 'Empleados',
  movimientos: 'Movimientos',
  nomina: 'Nóminas',
  liquidaciones: 'Liquidaciones',
  declaraciones: 'Declaraciones',
  cierre: 'Nóminas',
};

const NOMBRE_PASO: Record<IdPasoChecklist, string> = {
  parametros: 'Parámetros',
  fichas: 'Fichas',
  movimientos: 'Movimientos',
  nomina: 'Nómina',
  liquidaciones: 'Liquidaciones',
  declaraciones: 'LRE y Previred',
  cierre: 'Cierre',
};

const NOTA_ESTADO: Partial<Record<EstadoPasoChecklist, string>> = {
  revisar: 'Por revisar',
  'sin-datos': 'Sin datos',
};

/**
 * Lista «Pendiente hoy»: los pasos del mes que se pueden trabajar ahora. El
 * paso de movimientos se separa en movimientos y licencias, porque se
 * resuelven en pantallas distintas.
 */
export function construirPendientesHoy(
  checklist: ChecklistMes,
  atencion: readonly ResumenAtencionItem[],
): PendienteHoy[] {
  const deAtencion = (id: string, modulo: string): PendienteHoy[] =>
    atencion
      .filter((item) => item.id === id)
      .map(({ titulo, detalle, ruta }) => ({ id, titulo, modulo, detalle, ruta }));

  return checklist.pasos.flatMap((paso): PendienteHoy[] => {
    if (paso.id === 'movimientos') {
      return [
        ...deAtencion('movimientos', 'Movimientos'),
        ...deAtencion('licencias', 'Licencias médicas'),
      ];
    }
    const propio: PendienteHoy[] =
      paso.estado === 'pendiente' || paso.estado === 'revisar'
        ? [
            {
              id: paso.id,
              titulo: paso.titulo,
              modulo: MODULO_PASO[paso.id],
              detalle: paso.detalle,
              ruta: paso.ruta,
              queryParams: paso.queryParams,
            },
          ]
        : [];
    // La nómina del mes ya cuenta sus críticas; esto cubre las de otras nóminas del período.
    return paso.id === 'nomina' && paso.estado !== 'revisar'
      ? [...propio, ...deAtencion('nominas-criticas', 'Nóminas')]
      : propio;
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

export function construirRecorridoMes(checklist: ChecklistMes): PasoRecorridoMes[] {
  return checklist.pasos.map((paso) => {
    const actual = paso.id === checklist.siguiente?.id;
    return {
      id: paso.id,
      label: NOMBRE_PASO[paso.id],
      estado: paso.estado === 'listo' ? 'listo' : actual ? 'actual' : 'pendiente',
      nota: actual ? 'Está aquí' : (NOTA_ESTADO[paso.estado] ?? ''),
      detalle: paso.detalle,
      ruta: paso.ruta,
      queryParams: paso.queryParams,
    };
  });
}
