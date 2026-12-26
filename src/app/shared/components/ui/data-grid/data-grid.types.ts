import type { MessageBoxVariant } from '../feedback/message-box/message-box.types';

export type DataGridColumnAlign = 'left' | 'center' | 'right';
export type DataGridColumnType = 'text' | 'number' | 'date';
export type DataGridSortDirection = 'asc' | 'desc';
export type DataGridBulkAction = 'activate' | 'deactivate' | 'change-status' | string;
export type DataGridFilterType = 'select' | 'text' | 'date' | 'date-range' | 'multiple' | 'number-range';
export type DataGridTextOperator = 'contains' | 'startsWith' | 'endsWith' | 'equals';
export type DataGridSelectOperator = 'equals';
export type DataGridDateOperator = 'on' | 'before' | 'after' | 'between';
export type DataGridFilterOperator = DataGridTextOperator | DataGridSelectOperator | DataGridDateOperator;
export type DataGridFilterNormalization = 'text' | 'rut' | 'none';
export type DataGridFilterMatchMode = 'default' | 'tokens';
export type DataGridFilterChipsDisplay = 'whenFiltersVisible' | 'whenFiltersHidden' | 'always' | 'never';
export type DataGridHeaderCountDisplay = 'badge' | 'text';
export type DataGridToolbarLayout = 'default' | 'operativa';

export interface DataGridDateRangeValue {
  from?: string;
  to?: string;
}

/**
 * `multiple` guarda una lista; `date-range` y `number-range`, un rango. Los montos van en el
 * rango como texto sin puntos (`{ from: '600000' }`).
 */
export type DataGridFilterValue = string | string[] | DataGridDateRangeValue;

/** Rango listo para elegir. Ej.: «Durante 2026», «Hasta $600.000». */
export interface DataGridRangoSugerido extends DataGridDateRangeValue {
  label: string;
}

export interface DataGridFilter<T = unknown> {
  id: string;
  label: string;
  field: keyof T;
  type?: DataGridFilterType;
  operator?: DataGridFilterOperator;
  initialValue?: DataGridFilterValue;
  predicate?: (row: T, value: DataGridFilterValue) => boolean;
  normalize?: DataGridFilterNormalization;
  matchMode?: DataGridFilterMatchMode;
  emptyLabel?: string;
  placeholder?: string;
  options?: Array<string | { label: string; value: string; count?: number }>;
  /** Explicación breve del filtro, en un «?» junto a la etiqueta. */
  ayuda?: string;
  /** `pestanas`: se muestra como pestañas en la barra de la grilla, no en el panel de filtros. */
  presentacion?: 'pestanas';
  /** Título bajo el que se agrupa en el panel de filtros. Ej.: «Trabajo». */
  tema?: string;
  /** Texto de una opción elegida que ya no está en `options` (p. ej. un filtro guardado). */
  nombreOpcion?: (valor: string) => string;
  /** Rangos listos para elegir en el panel (`date-range` y `number-range`). */
  rangos?: DataGridRangoSugerido[];
  /** Cómo se escribe un `number-range`. Por defecto, `monto` («$600.000»). */
  formato?: 'monto' | 'numero';
  /** Para filtros fecha (date / date-range): límite inferior inclusivo (ISO yyyy-mm-dd). */
  min?: string;
  /** Para filtros fecha (date / date-range): límite superior inclusivo (ISO yyyy-mm-dd). */
  max?: string;
  /**
   * Para fechas reales (ej. ingreso trabajador): bloquea fechas futuras.
   * Se traduce a `max = hoy` salvo que `max` sea más restrictivo.
   */
  disallowFuture?: boolean;
}

export interface DataGridCellContext<T> {
  $implicit: T;
  row: T;
  column: DataGridColumn<T>;
  value: unknown;
  index: number;
}

/**
 * Contexto del template de detalle expandible (filas expandibles opt-in).
 *
 * Consumidores proyectan
 * `<ng-template appDataGridRowDetail let-row let-i="index" let-collapse="collapse">…</ng-template>`
 * para definir qué se muestra cuando una fila se expande.
 */
export interface DataGridRowDetailContext<T> {
  $implicit: T;
  row: T;
  index: number;
  /** Cierra esta fila expandida (útil para un botón "Cerrar" en el detalle). */
  collapse: () => void;
}

/** Callout dismissible anclado al chevron de la primera fila (sin persistencia interna). */
export interface DataGridExpandHint {
  text: string;
  dismissLabel?: string;
  /** Lo resuelve el consumidor (p. ej. consulta BD). */
  visible: boolean;
}

export interface DataGridColumn<T = unknown> {
  id: string;
  header: string;
  field?: keyof T;
  visible?: boolean;
  width?: string;
  minWidth?: string;
  align?: DataGridColumnAlign;
  sortable?: boolean;
  type?: DataGridColumnType;
  hideable?: boolean;
  headerClass?: string;
  cellClass?: string;
  widthClass?: string;
  /** Explicación breve del dato, en un «?» junto al título. */
  ayuda?: string;
  /** Columna del monto principal: fondo celeste, como una columna contable. */
  destacada?: boolean;
  /** En la tarjeta móvil se muestra solo el valor: para textos que se entienden sin su título. */
  sinTituloEnMovil?: boolean;
  /**
   * Total de la columna, en una fila fija al pie de la tabla. Recibe todas las filas del
   * filtro, no solo la página. En modo servidor no se muestra: la grilla tiene solo una página.
   */
  total?: (rows: T[]) => string;
  priorityResponsive?: 'primary' | 'secondary' | 'tertiary' | number;
  format?: (value: unknown, row: T, index: number) => string | number;
  /**
   * Si es `false`, no se muestra un control de filtro derivado de esta columna.
   * Por defecto se considera true (comportamiento anterior).
   */
  filterable?: boolean;
  /**
   * Si la columna se oculta, define si el filtro asociado debe seguir visible.
   * Útil para filtros de negocio (ej. estado, cargo) aunque la columna no se muestre.
   */
  showFilterWhenHidden?: boolean;
}

export type DataGridExportScope = 'page' | 'selected' | 'filtered';

export interface DataGridExportEvent<T = unknown> {
  scope: DataGridExportScope;
  rows: T[];
  columns: DataGridColumn<T>[];
  includeHiddenColumns: boolean;
}

/**
 * Alcance de una acción masiva:
 * - `page`: solo las filas seleccionadas visibles (comportamiento histórico).
 * - `all-filtered`: todo el universo filtrado en servidor; `rows` trae solo la
 *   página visible y el consumidor debe resolver los ids restantes vía RPC.
 */
export type DataGridBulkActionScope = 'page' | 'all-filtered';

export interface DataGridBulkActionEvent<T = unknown> {
  action: DataGridBulkAction;
  rows: T[];
  value?: string;
  label?: string;
  scope?: DataGridBulkActionScope;
}

export interface DataGridBulkActionResult<T = unknown> {
  action: DataGridBulkAction;
  rows?: T[];
  status: 'success' | 'partial' | 'error';
  processed: number;
  total: number;
  message?: string;
}

export interface DataGridBulkActionOption {
  id: DataGridBulkAction;
  label: string;
  value?: string;
  tone?: 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'blocked';
  /** Si es true, emite `bulkAction` sin modal de confirmación previo. */
  skipConfirm?: boolean;
  confirmLabel?: string;
  confirmTitle?: string;
  confirmMessage?: string;
}

/** Consulta emitida por `app-data-grid` en modo servidor (F07 dotación). */
export interface DataGridServerQuery {
  page: number;
  pageSize: number;
  filterValues: Record<string, DataGridFilterValue>;
  /** Solo con `resumenServidor`; `null` si la grilla no tiene un orden elegido. */
  orden?: { columnId: string; direction: DataGridSortDirection } | null;
}

/**
 * Lo que el servidor sabe de las filas que no vienen en la página. Con él, una grilla en modo
 * servidor ordena, cuenta las opciones del panel, suma y conserva la selección entre páginas.
 */
export interface DataGridResumenServidor {
  /** Clave (`trackBy`) de todas las filas del resultado, en su orden. */
  claves: readonly unknown[];
  /** Por filtro y opción (o `claveRango`), cuántas filas trae con los demás filtros puestos. */
  cuentas: Readonly<Record<string, Readonly<Record<string, number>>>>;
  /** Por filtro, cuántas filas vuelven si se quita solo ese. */
  fueraSoloPor: Readonly<Record<string, number>>;
  /** Cumplen la búsqueda, sin contar los filtros del panel. */
  sinFiltros: number;
  /** No hay ninguna fila, con o sin filtros. */
  sinFilas: boolean;
  /** Total de cada columna, ya escrito. */
  totales: Readonly<Record<string, string>>;
  /** Se está pidiendo otra página: la que está a la vista sigue ahí hasta que llegue. */
  actualizando: boolean;
}

/** Cómo se nombran las filas en los textos de la grilla. */
export interface DataGridSustantivo {
  uno: string;
  varios: string;
  /** Inicio de los textos sin resultados: «Nadie», «Ninguna nómina». */
  ninguno: string;
}

/** Texto con partes destacadas: `['Hay ', { fuerte: '3 personas' }, ' en Todos.']`. */
export type DataGridTexto = string | readonly (string | { fuerte: string })[];

export interface DataGridAccionVacio {
  id: string;
  label: string;
}

/** Contenido del recuadro que aparece cuando no hay filas. */
export interface DataGridCasoVacio {
  icono?: 'vacio' | 'busqueda' | 'filtros' | 'error' | 'listo';
  /** `bien` (verde): no queda nada pendiente. `aviso` (ámbar): algo falló. */
  tono?: 'normal' | 'bien' | 'aviso';
  titulo: string;
  texto: DataGridTexto;
  accion?: DataGridAccionVacio;
  enlace?: DataGridAccionVacio;
}

/** Lo que la pantalla necesita saber para entregar un caso propio. */
export interface DataGridContextoVacio {
  busqueda: string;
  filtrosPuestos: number;
  filterValues: Record<string, DataGridFilterValue>;
}
