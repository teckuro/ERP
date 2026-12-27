/**
 * Presenter de la grilla del paso Dotación (F3e-2).
 *
 * Calcula contadores y descripciones operativas a partir de las filas
 * resumidas que entrega `NominaPeriodoService.filtrarDotacion`. No tiene
 * dependencia con Angular: es un módulo puro testeable.
 *
 * Expone también el contrato declarativo (columnas y filtros) que consume
 * `app-data-grid` en el paso Dotación, reusando el mismo patrón que el
 * Administrador de Nóminas.
 */

import type {
  DataGridColumn,
  DataGridFilter,
  DataGridFilterValue,
} from '../../../../shared/components/ui/data-grid/data-grid.types';
import type {
  EstadoTono,
  GridPestana,
} from '../../../../shared/components/ui/data-grid/data-grid-piezas';
import { formatearClp } from '../../../../shared/dominio/moneda';
import type {
  DotacionResumenNomina,
  DetalleTrabajadorNomina,
  EstadoTrabajadorNomina,
  FilaTrabajadorNominaResumen,
  FiltroRapidoDotacion,
} from '../../models/nomina-periodo.models';

export interface DotacionGridStats {
  total: number;
  listos: number;
  conAdvertencias: number;
  conCriticos: number;
  bloqueados: number;
}

export interface DotacionGridResumen {
  filas: FilaTrabajadorNominaResumen[];
  total: number;
  stats: DotacionGridStats;
  hayFiltrosActivos: boolean;
}

const ESTADOS_DOTACION: ReadonlyArray<FilaTrabajadorNominaResumen['estado']> = [
  'listo',
  'advertencia',
  'critico',
  'bloqueado',
];

export function calcularStatsDotacion(filas: FilaTrabajadorNominaResumen[]): DotacionGridStats {
  const stats: DotacionGridStats = {
    total: filas.length,
    listos: 0,
    conAdvertencias: 0,
    conCriticos: 0,
    bloqueados: 0,
  };
  for (const fila of filas) {
    switch (fila.estado) {
      case 'listo':
        stats.listos += 1;
        break;
      case 'advertencia':
        stats.conAdvertencias += 1;
        break;
      case 'critico':
        stats.conCriticos += 1;
        break;
      case 'bloqueado':
        stats.bloqueados += 1;
        break;
    }
  }
  return stats;
}

export function statsDesdeResumenDotacion(resumen: DotacionResumenNomina): DotacionGridStats {
  return {
    total: resumen.total,
    listos: resumen.listos,
    conAdvertencias: resumen.conAdvertencias,
    conCriticos: resumen.conCriticos,
    bloqueados: resumen.bloqueados,
  };
}

export function filtroDotacionDesdeGrid(
  values: Record<string, DataGridFilterValue>,
): FiltroRapidoDotacion {
  const filtro: FiltroRapidoDotacion = {};
  const estado = values['estado'];
  if (typeof estado === 'string' && estado.trim()) {
    filtro.estado = estado as EstadoTrabajadorNomina;
  }
  const incidencias = values['incidencias'];
  if (incidencias === 'con') filtro.conIncidencias = true;
  if (incidencias === 'sin') filtro.conIncidencias = false;
  const movimientos = values['movimientos'];
  if (movimientos === 'con') filtro.conMovimientos = true;
  if (movimientos === 'sin') filtro.conMovimientos = false;
  const busqueda = values['busqueda'];
  if (typeof busqueda === 'string' && busqueda.trim()) {
    filtro.busqueda = busqueda.trim();
  }
  return filtro;
}

export function hayFiltrosActivos(filtro: FiltroRapidoDotacion): boolean {
  return Boolean(
    filtro.estado ||
      filtro.segmentoId ||
      filtro.conIncidencias !== undefined ||
      filtro.conMovimientos !== undefined ||
      (filtro.busqueda && filtro.busqueda.trim().length > 0),
  );
}

export function etiquetaEstadoDotacion(estado: FilaTrabajadorNominaResumen['estado']): string {
  switch (estado) {
    case 'listo':
      return 'Listo';
    case 'advertencia':
      return 'Con advertencia';
    case 'critico':
      return 'Con incidencia crítica';
    case 'bloqueado':
      return 'Bloqueado';
    default:
      return estado;
  }
}

export function listaEstadosDotacion(): ReadonlyArray<FilaTrabajadorNominaResumen['estado']> {
  return ESTADOS_DOTACION;
}

/** Clave de persistencia local de la grilla del paso Dotación. */
export const PERSISTENCIA_GRILLA_DOTACION = 'nomina-v2-dotacion-grid-v2';

/**
 * Columnas declarativas para `app-data-grid` en el paso Dotación.
 *
 * - `acciones`: columna no filtrable que el componente sobreescribe con
 *   `<ng-template appDataGridCell="acciones">` para mostrar "Ver detalle".
 * - El estado se renderiza con una píldora vía template; el `field` permite
 *   el ordenamiento por estado nativo del data-grid.
 */
export const COLUMNAS_DOTACION: DataGridColumn<FilaTrabajadorNominaResumen>[] = [
  {
    id: 'nombre',
    header: 'Trabajador',
    field: 'nombre',
    type: 'text',
    minWidth: '14rem',
    priorityResponsive: 'primary',
    hideable: false,
    sortable: true,
    filterable: false,
  },
  {
    id: 'estado',
    header: 'Estado',
    field: 'estado',
    type: 'text',
    width: '13rem',
    minWidth: '10rem',
    priorityResponsive: 'secondary',
    sortable: true,
    filterable: false,
  },
  {
    id: 'observaciones',
    header: 'Observaciones',
    type: 'text',
    minWidth: '10rem',
    format: (_valor, fila) => etiquetaObservaciones(fila),
    priorityResponsive: 'secondary',
    sortable: false,
    filterable: false,
  },
  {
    id: 'totalMovimientos',
    header: 'Movimientos',
    field: 'totalMovimientos',
    type: 'number',
    width: '6rem',
    minWidth: '5rem',
    align: 'right',
    headerClass: 'text-right',
    cellClass: 'text-right',
    priorityResponsive: 'tertiary',
    sortable: true,
    filterable: false,
  },
  {
    id: 'acciones',
    header: 'Acciones',
    type: 'text',
    width: '8rem',
    minWidth: '7rem',
    align: 'center',
    headerClass: 'text-center',
    cellClass: 'text-center',
    priorityResponsive: 'secondary',
    sortable: false,
    filterable: false,
  },
];

/**
 * Filtros declarativos para `app-data-grid` en el paso Dotación.
 *
 * - "Estado" filtra por la severidad del trabajador (listo, advertencia,
 *   crítico, bloqueado).
 * - "Incidencias" / "Movimientos" replican los selects rápidos previos.
 */
export function FILTROS_DOTACION(
  _filas: readonly FilaTrabajadorNominaResumen[],
): DataGridFilter<FilaTrabajadorNominaResumen>[] {
  return [
    {
      id: 'busqueda',
      label: 'Buscar',
      field: 'nombre',
      type: 'text',
      operator: 'contains',
      placeholder: 'Nombre o RUT',
      predicate: () => true,
    },
    {
      id: 'estado',
      label: 'Estado',
      field: 'estado',
      type: 'select',
      operator: 'equals',
      emptyLabel: 'Todos',
      options: ESTADOS_DOTACION.map((estado) => ({
        label: etiquetaEstadoDotacion(estado),
        value: estado,
      })),
      predicate: (fila, value) => {
        if (!value || value === '') return true;
        return fila.estado === (value as EstadoTrabajadorNomina);
      },
    },
    {
      id: 'incidencias',
      label: 'Observaciones',
      field: 'totalIncidenciasCriticas',
      type: 'select',
      operator: 'equals',
      emptyLabel: 'Todas',
      options: [
        { label: 'Con observaciones', value: 'con' },
        { label: 'Sin observaciones', value: 'sin' },
      ],
      predicate: (fila, value) => {
        const total = fila.totalIncidenciasCriticas + fila.totalAdvertencias;
        if (value === 'con') return total > 0;
        if (value === 'sin') return total === 0;
        return true;
      },
    },
    {
      id: 'movimientos',
      label: 'Movimientos',
      field: 'totalMovimientos',
      type: 'select',
      operator: 'equals',
      emptyLabel: 'Todos',
      options: [
        { label: 'Con movimientos', value: 'con' },
        { label: 'Sin movimientos', value: 'sin' },
      ],
      predicate: (fila, value) => {
        if (value === 'con') return fila.totalMovimientos > 0;
        if (value === 'sin') return fila.totalMovimientos === 0;
        return true;
      },
    },
  ];
}

export type PestanaDotacion = 'todos' | 'observaciones';

export function pestanasDotacion(resumen: DotacionResumenNomina): GridPestana[] {
  return [
    { id: 'todos', label: 'Todos', count: resumen.total },
    {
      id: 'observaciones',
      label: 'Con observaciones',
      count: resumen.conAdvertencias + resumen.conCriticos + resumen.bloqueados,
    },
  ];
}

/** Los filtros de la grilla más lo que pide la pestaña. */
export function filtroDePestana(
  pestana: PestanaDotacion,
  filtro: FiltroRapidoDotacion,
): FiltroRapidoDotacion {
  return pestana === 'observaciones' ? { ...filtro, conIncidencias: true } : filtro;
}

export function tonoEstadoDotacion(estado: EstadoTrabajadorNomina): EstadoTono {
  if (estado === 'listo') return 'listo';
  return estado === 'advertencia' ? 'pendiente' : 'critico';
}

export function etiquetaObservaciones(
  fila: Pick<FilaTrabajadorNominaResumen, 'totalIncidenciasCriticas' | 'totalAdvertencias'>,
): string {
  const { totalIncidenciasCriticas: criticas, totalAdvertencias: advertencias } = fila;
  return (
    [
      criticas > 0 ? `${criticas} ${criticas === 1 ? 'crítica' : 'críticas'}` : '',
      advertencias > 0
        ? `${advertencias} ${advertencias === 1 ? 'advertencia' : 'advertencias'}`
        : '',
    ]
      .filter(Boolean)
      .join(' y ') || '—'
  );
}

const SEVERIDAD = {
  critica: 'Impide aprobar la nómina',
  advertencia: 'Advertencia por decidir',
  informativa: 'Solo para saber',
} as const;
const ESTADO_MOVIMIENTO: Readonly<Record<string, string>> = {
  aplicado: 'Cargado a la nómina',
  pendiente: 'Por cargar',
  omitido: 'Omitido este mes',
  anulado: 'Anulado',
};

export interface DetalleTrabajadorVista {
  observaciones: Array<{ id: string; texto: string; severidad: string }>;
  movimientos: Array<{
    id: string;
    texto: string;
    estado: string;
    monto: string;
    efecto: 'suma' | 'descuenta' | '';
  }>;
}

export function detalleTrabajadorVista(detalle: DetalleTrabajadorNomina): DetalleTrabajadorVista {
  return {
    observaciones: detalle.incidencias.map((incidencia) => ({
      id: incidencia.id,
      texto: incidencia.mensaje,
      severidad: SEVERIDAD[incidencia.severidad],
    })),
    movimientos: detalle.movimientos.map((movimiento) => ({
      id: movimiento.id,
      texto: movimiento.glosa || enPalabras(movimiento.tipo),
      estado: ESTADO_MOVIMIENTO[movimiento.estado] ?? enPalabras(movimiento.estado),
      monto: movimiento.monto == null ? '' : formatearClp(movimiento.monto),
      efecto:
        movimiento.categoria === 'haber'
          ? 'suma'
          : movimiento.categoria === 'descuento'
            ? 'descuenta'
            : '',
    })),
  };
}

function enPalabras(codigo: string): string {
  const texto = codigo.replace(/_/g, ' ').toLowerCase().trim();
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}
