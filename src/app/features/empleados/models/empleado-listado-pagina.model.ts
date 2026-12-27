import type {
  DataGridDateRangeValue,
  DataGridFilterValue,
  DataGridSortDirection,
} from '../../../shared/components/ui/data-grid';
import type { EmpleadoListado } from './empleado-listado.model';

/** Pestañas del listado (E5). «En alta» reúne borradores y fichas en proceso. */
export type VistaListadoEmpleados = 'activos' | 'alta' | 'todos';

/** Lo que se le pide a la base: pestaña, filtros, orden y página. */
export interface ConsultaEmpleados {
  vista: VistaListadoEmpleados;
  /** Valores de los filtros de la grilla, por id. Los vacíos no se envían. */
  filtros: Readonly<Record<string, DataGridFilterValue>>;
  orden: { columnId: string; direction: DataGridSortDirection };
  pagina: number;
  /** `null`: todas las filas del resultado (descargar, cambiar el estado de todos). */
  porPagina: number | null;
  /** Rangos sugeridos de cada filtro de rango, para saber a cuántas personas trae cada uno. */
  rangos?: Readonly<Record<string, readonly DataGridDateRangeValue[]>>;
}

/** Una página del listado y lo que se necesita saber de las personas que no vienen en ella. */
export interface PaginaEmpleados {
  filas: EmpleadoListado[];
  /** Personas que cumplen los filtros, en todas las páginas. */
  total: number;
  /** Sus ids, en el orden del listado: por ahí avanza la ficha. */
  ids: number[];
  vistas: Record<VistaListadoEmpleados, number>;
  /** Por filtro y opción, cuántas personas trae con los demás filtros puestos. */
  opciones: Record<string, Record<string, number>>;
  /** Cuántas personas de la empresa tienen cada dato pendiente. */
  pendientes: Record<string, number>;
  /** Suma de sueldos por moneda. */
  sueldos: Record<string, number>;
  /** Por filtro, cuántas personas vuelven si se quita solo ese. */
  fueraSoloPor: Record<string, number>;
  /** Cumplen la búsqueda en la pestaña abierta, sin contar los demás filtros. */
  sinFiltros: number;
  busquedaEnTodos: number;
  situacionEnTodos: number;
  situacionEnAlta: number;
  /** Figuran aptas y ya no cumplen la regla: hay que corregir su registro. */
  desactualizadas: number[];
}

export const PAGINA_VACIA: PaginaEmpleados = {
  filas: [],
  total: 0,
  ids: [],
  vistas: { activos: 0, alta: 0, todos: 0 },
  opciones: {},
  pendientes: {},
  sueldos: {},
  fueraSoloPor: {},
  sinFiltros: 0,
  busquedaEnTodos: 0,
  situacionEnTodos: 0,
  situacionEnAlta: 0,
  desactualizadas: [],
};
