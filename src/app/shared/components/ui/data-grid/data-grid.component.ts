import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  afterNextRender,
  ChangeDetectorRef,
  Component,
  ContentChildren,
  ContentChild,
  DoCheck,
  ElementRef,
  EventEmitter,
  HostBinding,
  HostListener,
  Injector,
  Input,
  OnDestroy,
  OnChanges,
  Output,
  QueryList,
  SimpleChanges,
  TemplateRef,
  ViewChild,
  inject,
} from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronLeft,
  ChevronsLeft,
  ChevronsRight,
  ChevronRight,
  CheckCircle,
  Columns3,
  Download,
  Filter,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-angular/src/icons';

import { CardComponent } from '../primitives/card.component';
import { CalendarInputComponent } from '../forms/calendar-input/calendar-input.component';
import { TooltipComponent } from '../tooltip/tooltip.component';
import { MessageBoxComponent } from '../feedback/message-box/message-box.component';
import type { MessageBoxAction, MessageBoxVariant } from '../feedback/message-box/message-box.types';
import { GridPestanasComponent } from './data-grid-piezas';
import {
  DataGridBarraMovilComponent,
  DataGridBotonesFiltrosComponent,
  DataGridEtiquetasComponent,
} from './data-grid-barras';
import { DataGridBusquedaComponent } from './data-grid-busqueda.component';
import {
  ACCION_GRILLA,
  type AnalisisFilas,
  analizarFilas,
  casoSinDatos,
  coincideMultiple,
  coincideRangoNumerico,
  comoLista,
  esBusqueda,
  type EtiquetaFiltro,
  etiquetasPuestas,
  filtroAQuitar,
  filtroPuesto,
  miles,
  opcionesDe,
  type OpcionFiltro,
  type OpcionOrden,
  opcionesOrden,
  recordar,
  textoFiltro,
  vuelvenAlQuitar,
} from './data-grid-filtros.rules';
import { DataGridHojaOrdenComponent } from './data-grid-hoja-orden.component';
import { DataGridPanelFiltrosComponent } from './data-grid-panel-filtros.component';
import { DataGridSinDatosComponent } from './data-grid-sin-datos.component';
import type {
  DataGridBulkAction,
  DataGridBulkActionEvent,
  DataGridBulkActionOption,
  DataGridBulkActionResult,
  DataGridCasoVacio,
  DataGridCellContext,
  DataGridColumn,
  DataGridColumnType,
  DataGridContextoVacio,
  DataGridDateRangeValue,
  DataGridExportEvent,
  DataGridExpandHint,
  DataGridExportScope,
  DataGridFilter,
  DataGridFilterChipsDisplay,
  DataGridFilterNormalization,
  DataGridFilterOperator,
  DataGridFilterValue,
  DataGridHeaderCountDisplay,
  DataGridRowDetailContext,
  DataGridSortDirection,
  DataGridSustantivo,
  DataGridToolbarLayout,
  DataGridResumenServidor,
  DataGridServerQuery,
} from './data-grid.types';
export * from './data-grid.types';
export {
  DataGridCellDirective,
  DataGridPrimaryActionMenuDirective,
  DataGridRowDetailDirective,
} from './data-grid.directives';
import { DataGridFijasDirective } from './data-grid-fijas.directive';
import {
  DataGridCellDirective,
  DataGridPrimaryActionMenuDirective,
  DataGridRowDetailDirective,
} from './data-grid.directives';

interface DataGridNotice {
  variant: Exclude<MessageBoxVariant, 'loading'>;
  title: string;
  message: string;
}

function esPantallaAngosta(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 767px)').matches;
}

/** El mismo orden que `localeCompare`, sin crear un comparador por cada par de filas. */
const ORDEN_TEXTO = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });

@Component({
  selector: 'app-data-grid',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    LucideAngularModule,
    CardComponent,
    CalendarInputComponent,
    MessageBoxComponent,
    TooltipComponent,
    DataGridBarraMovilComponent,
    DataGridBotonesFiltrosComponent,
    DataGridBusquedaComponent,
    DataGridEtiquetasComponent,
    DataGridFijasDirective,
    DataGridHojaOrdenComponent,
    DataGridPanelFiltrosComponent,
    DataGridSinDatosComponent,
  ],
  templateUrl: './data-grid.component.html',
  styleUrl: './data-grid.component.css',
})
export class DataGridComponent<T = unknown> implements OnChanges, DoCheck, OnDestroy {
  @HostBinding('class.data-grid-host--sized')
  get hostSizedClass(): boolean {
    return !!this.normalizeCssSize(this.gridHeight);
  }

  @HostBinding('style')
  get hostStyles(): Record<string, string> {
    const height = this.normalizeCssSize(this.gridHeight);
    if (!height) {
      return {};
    }

    return {
      display: 'flex',
      'flex-direction': 'column',
      height,
      'max-height': height,
      'min-height': '0',
    };
  }

  @Input() title = '';
  @Input() showHeader = true;
  /** Barra superior: default (SaaS) u operativa (paginación compacta tipo ERP). */
  @Input() toolbarLayout: DataGridToolbarLayout = 'default';
  @Input() columns: DataGridColumn<T>[] = [];
  @Input() rows: T[] = [];
  @Input() filters: DataGridFilter<T>[] = [];
  @Input() filtersEnabled = false;
  @Input() deferFiltersWhenRowsEmpty = false;
  /** En grillas padre: filtros siempre visibles, sin toggle. */
  @Input() filtersCollapsible = true;
  /**
   * Controla la fila de chips de filtros activos.
   * Por defecto conserva el comportamiento previo (chips visibles cuando los filtros están visibles).
   */
  @Input() filterChipsDisplay: DataGridFilterChipsDisplay = 'whenFiltersHidden';
  /** Cómo renderizar el conteo de resultados en el header. */
  @Input() headerCountDisplay: DataGridHeaderCountDisplay = 'badge';
  /** Texto del conteo (ej. "resultados"). */
  @Input() headerCountNoun = 'resultados';
  /** Mostrar "· N filtro(s) activo(s)" en el header cuando aplique. */
  @Input() headerShowActiveFiltersCount = false;
  /** Empty state cuando hay filtros activos pero 0 resultados. */
  @Input() emptyTitleWhenFiltered = 'No se encontraron registros con los filtros aplicados.';
  @Input() emptyDescriptionWhenFiltered = 'Ajuste o limpie los filtros para ampliar los resultados.';
  @Input() primaryActionLabel = '';
  /** Deshabilita el CTA primario de la toolbar (p. ej. falta contexto previo). */
  @Input() primaryActionDisabled = false;
  /** Tooltip del CTA primario cuando está deshabilitado o como ayuda contextual. */
  @Input() primaryActionTooltip = '';
  /** `false` quita el «+» del botón del estado vacío cuando la acción no crea nada. */
  @Input() primaryActionCrea = true;
  /** Para accesibilidad: refleja si el popover del primary action está abierto. */
  @Input() primaryActionMenuOpen = false;
  @Input() showExportAction = false;
  /** Muestra el botón «Refrescar grilla» también en la barra operativa (emite `refresh`). */
  @Input() showRefreshAction = false;
  @Input() selectable = false;
  @Input() selectionLabel = 'registros';
  /**
   * Opt-in: filas cuya casilla no puede marcarse/desmarcarse (p. ej. ya incluidas
   * en nómina). No altera grillas existentes si no se provee.
   */
  @Input() isRowSelectionDisabled: ((row: T) => boolean) | null = null;
  /**
   * Opt-in: filas bloqueadas que se muestran marcadas sin entrar al set de
   * selección activa (p. ej. trabajador ya en dotación).
   */
  @Input() isRowSelectionLockedChecked: ((row: T) => boolean) | null = null;
  /**
   * Habilita filas expandibles. Cuando es true Y el consumidor proyecta un
   * `<ng-template appDataGridRowDetail>` dentro del `<app-data-grid>`, cada
   * fila gana un chevron al inicio que abre un panel de detalle inline.
   *
   * Opt-in: por defecto false → no afecta ninguna grilla existente. Si se
   * activa sin proyectar el template, el chevron NO aparece (degradación
   * silenciosa) para no mostrar un botón inerte.
   */
  @Input() expandableRows = false;
  /**
   * Función de identidad para trackear filas expandidas. Por defecto usa
   * la referencia del objeto. Si tu dataset se regenera con cada fetch,
   * provee `(row) => row.id` para preservar la expansión entre cargas.
   */
  @Input() rowExpansionKey: (row: T) => unknown = (row) => row;
  /**
   * Ancla el chevron dentro de la columna indicada (sin columna Detalle dedicada).
   * Si el id no existe en columnas visibles, degrada al modo columna dedicada.
   */
  @Input() expandAnchorColumnId: string | null = null;
  /** Callout informativo en el chevron de la primera fila visible. */
  @Input() expandHint: DataGridExpandHint | null = null;
  @Input() expandRowLabel = 'Ver detalle';
  @Input() collapseRowLabel = 'Ocultar detalle';
  @Input() persistenceKey = '';
  @Input() maxItems = 10;
  @Input() pageSizeOptions = [10, 25, 50, 100];
  @Input() gridHeight: string | number = '';
  @Input() cardClassName = '';
  @Input() className = '';
  @Input() emptyTitle = 'No se encontraron resultados';
  @Input() emptyDescription = 'Prueba ajustando la busqueda o los filtros.';
  @Input() loading = false;
  @Input() loadingLabel = 'Cargando resultados...';
  /** Paginación/filtros resueltos en servidor; `rows` ya viene recortado por página. */
  @Input() serverSide = false;
  /** Total de filas en servidor (requerido si `serverSide`). */
  @Input() totalRowCount = 0;
  /** En modo servidor: los `total` de las columnas ya cuentan todas las filas, no solo la página. */
  @Input() totalesCompletos = false;
  /**
   * Opt-in (solo `serverSide`): lo que el servidor contó de todo el resultado. Activa el orden por
   * columna, las cantidades del panel, los totales y la selección entre páginas.
   */
  @Input() resumenServidor: DataGridResumenServidor | null = null;
  @Input() mensajeError = '';
  @Input() hoverRows = true;
  @Input() bulkActionLoading = false;
  @Input() bulkActionResult: DataGridBulkActionResult<T> | null = null;
  /**
   * Opt-in (solo `serverSide`): permite extender la selección de la página al
   * universo filtrado completo. El consumidor recibe `scope: 'all-filtered'`
   * en el evento y resuelve los ids restantes vía RPC.
   */
  @Input() bulkSelectAllFiltered = false;
  @Input() bulkActions: DataGridBulkActionOption[] = [
    { id: 'activate', label: 'Activar', value: 'activo', tone: 'success', confirmLabel: 'Activar selección' },
    { id: 'deactivate', label: 'Desactivar', value: 'inactivo', tone: 'danger', confirmLabel: 'Desactivar selección' },
    { id: 'change-status', label: 'Suspender', value: 'suspendido', tone: 'warning', confirmLabel: 'Suspender selección' },
  ];
  /** Acciones masivas que dependen de lo seleccionado. Ej.: «Autorizar 3». Reemplaza a `bulkActions`. */
  @Input() accionesSeleccion: ((filas: T[]) => DataGridBulkActionOption[]) | null = null;
  /** Texto propio de la selección. Ej.: «2 seleccionadas, $1.877.406». */
  @Input() resumenSeleccion: ((filas: T[]) => string) | null = null;
  @Input() trackBy: (index: number, row: T) => unknown = (index) => index;
  /**
   * Opt-in: búsqueda siempre a la vista, filtros en un panel con cantidades, etiquetas en una
   * línea, recuadro «sin datos» y barra inferior en celular. Muestra solo los `filters` que
   * declara la pantalla, no los que se derivan de las columnas. El primero de texto es la búsqueda.
   */
  @Input() panelFiltros = false;
  /** Cómo se nombran las filas en los textos del panel y del recuadro. */
  @Input() sustantivo: DataGridSustantivo = {
    uno: 'registro',
    varios: 'registros',
    ninguno: 'Ningún registro',
  };
  /** Recuadro cuando todavía no hay ninguna fila. Sin él se usan `emptyTitle` y `emptyDescription`. */
  @Input() vacioInicial: DataGridCasoVacio | null = null;
  /**
   * Caso propio cuando no queda ninguna fila (p. ej. una pestaña vacía). Si devuelve `null`,
   * la grilla resuelve sola.
   */
  @Input() casoVacioPropio: ((contexto: DataGridContextoVacio) => DataGridCasoVacio | null) | null = null;
  /** Orden con que se abre la grilla la primera vez; después manda el que elija la persona. */
  @Input() ordenInicial: { columnId: string; direction: DataGridSortDirection } | null = null;
  /** Clave (`trackBy`) de la fila abierta en un panel: se marca y se lleva a la vista. */
  @Input() filaAbierta: unknown = null;
  /** Id de la acción elegida en un caso entregado por la pantalla. */
  @Output() readonly accionVacio = new EventEmitter<string>();
  /** Filas filtradas y ordenadas, de todas las páginas. En modo servidor, las de la página. */
  @Output() readonly filasVisiblesChange = new EventEmitter<T[]>();
  @Output() readonly refresh = new EventEmitter<void>();
  @Output() readonly primaryAction = new EventEmitter<void>();
  @Output('export') readonly exportRows = new EventEmitter<DataGridExportEvent<T>>();
  @Output() readonly bulkAction = new EventEmitter<DataGridBulkActionEvent<T>>();
  @Output() readonly retry = new EventEmitter<void>();
  @Output() readonly rowExpandToggle = new EventEmitter<{ row: T; expanded: boolean }>();
  @Output() readonly expandHintDismiss = new EventEmitter<void>();
  @Output() readonly serverQueryChange = new EventEmitter<DataGridServerQuery>();

  /** Botones del pie para moverse entre páginas. */
  readonly pasosPagina = [
    { id: 'primera', etiqueta: 'Primera página', icono: ChevronsLeft, atras: true },
    { id: 'anterior', etiqueta: 'Página anterior', icono: ChevronLeft, atras: true },
    { id: 'siguiente', etiqueta: 'Página siguiente', icono: ChevronRight, atras: false },
    { id: 'ultima', etiqueta: 'Última página', icono: ChevronsRight, atras: false },
  ] as const;
  /** Filtros a la vista antes de «Más filtros». */
  /** Cuántos filtros se ven antes de «Más filtros». */
  @Input() filtrosPrincipales = 4;
  @ContentChild(GridPestanasComponent) pestanasProyectadas?: GridPestanasComponent;
  /** Acción elegida en la lista «Cambiar estado a», antes de aplicarla. */
  accionMasivaElegida = '';
  readonly expandIcon = ChevronRight;
  readonly expandedIcon = ChevronDown;
  readonly downloadIcon = Download;
  readonly filterIcon = Filter;
  readonly plusIcon = Plus;
  readonly refreshIcon = RefreshCw;
  readonly selectionIcon = CheckCircle;
  readonly columnsIcon = Columns3;
  readonly sortNeutralIcon = ArrowUpDown;
  readonly sortAscIcon = ArrowUp;
  readonly sortDescIcon = ArrowDown;
  readonly clearIcon = X;
  readonly skeletonRows = Array.from({ length: 6 }, (_item, index) => index);
  readonly mobileSkeletonRows = Array.from({ length: 3 }, (_item, index) => index);
  currentPage = 1;
  pageInput = '1';
  showColumnPanel = false;
  showExportPanel = false;
  exportAllColumns = false;
  /** En pantallas angostas parte cerrado: los filtros taparían los registros. */
  showFilters = !esPantallaAngosta();
  masFiltros = false;
  effectivePageSize = 10;
  sortColumnId = '';
  sortDirection: DataGridSortDirection = 'asc';
  filterValues: Record<string, DataGridFilterValue> = {};
  draftFilterValues: Record<string, DataGridFilterValue> = {};
  pendingBulkAction: DataGridBulkActionOption | null = null;
  activeBulkAction: DataGridBulkAction | null = null;
  /** true cuando el usuario extendió la selección al universo filtrado (serverSide). */
  bulkScopeAllFiltered = false;
  notice: DataGridNotice | null = null;

  private visibleColumnIds = new Set<string>();
  private selectedRowKeys = new Set<unknown>();
  /** Con `resumenServidor`: las filas elegidas, también las de otras páginas. */
  private readonly filasElegidas = new Map<unknown, T>();
  private ultimoCasoVacio: DataGridCasoVacio | null = null;
  /** La fila abierta está en una página que todavía no llega. */
  private filaAbiertaPorVer = false;
  private expandedRowKeys = new Set<unknown>();
  private noticeTimeoutId = 0;
  private filtroTimeoutId = 0;
  private readonly cdr = inject(ChangeDetectorRef);
  private preferencesLoaded = false;

  // Panel de filtros (opt-in `panelFiltros`). Lo caro se calcula una vez por cambio.
  @HostBinding('class.data-grid-host--panel')
  get hostPanelClass(): boolean {
    return this.panelFiltros;
  }
  /** Filtro en que se abre el panel, o `null` si está cerrado. */
  panelAbierto: { id: string | null } | null = null;
  hojaOrdenAbierta = false;
  @ViewChild(DataGridBusquedaComponent) private readonly campoBusqueda?: DataGridBusquedaComponent;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly recordarFiltros = recordar<DataGridFilter<T>[]>();
  private readonly recordarAnalisis = recordar<AnalisisFilas<T>>();
  private readonly recordarOpciones = recordar<Map<string, readonly OpcionFiltro[]>>();
  private readonly recordarEtiquetas = recordar<EtiquetaFiltro[]>();
  private readonly recordarOrden = recordar<T[]>();
  private readonly recordarVisibles = recordar<T[]>();
  private ultimasVisibles: T[] | null = null;
  readonly coincideFila = (row: T, filter: DataGridFilter<T>, valor: DataGridFilterValue): boolean =>
    this.matchesFilter(row, filter, valor);
  readonly fechaMaxima = (filter: DataGridFilter<T>): string => this.dateFilterMax(filter);

  @ContentChildren(DataGridCellDirective)
  private readonly customCells?: QueryList<DataGridCellDirective<T>>;

  @ContentChild(DataGridPrimaryActionMenuDirective)
  private readonly primaryActionMenu?: DataGridPrimaryActionMenuDirective;

  @ContentChild(DataGridRowDetailDirective)
  private readonly rowDetailDirective?: DataGridRowDetailDirective<T>;

  @HostListener('document:click', ['$event'])
  closePanelsOnOutsideClick(event: MouseEvent): void {
    if (!this.showColumnPanel && !this.showExportPanel) {
      return;
    }

    const target = event.target;

    if (target instanceof Element && target.closest('[data-grid-overlay-root]')) {
      return;
    }

    this.closePanels();
  }

  @HostListener('document:keydown.escape')
  closePanelsOnEscape(): void {
    if (this.pendingBulkAction) {
      this.cancelBulkAction();
      return;
    }

    this.closePanels();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['filtersCollapsible'] || changes['filtersEnabled']) {
      if (this.filtersEnabled && !this.filtersCollapsible && !esPantallaAngosta()) {
        this.showFilters = true;
      }
    }

    if (changes['columns']) {
      this.syncVisibleColumns();
    }

    if (changes['persistenceKey']) {
      const prev = changes['persistenceKey'].previousValue as string | undefined;
      const curr = changes['persistenceKey'].currentValue as string | undefined;
      if (prev !== curr && prev !== undefined && curr) {
        this.filterValues = {};
        this.draftFilterValues = {};
        this.sortColumnId = '';
        this.sortDirection = 'asc';
        this.currentPage = 1;
        this.pageInput = '1';
        this.selectedRowKeys = new Set();
        this.visibleColumnIds = new Set(this.defaultVisibleColumnIds());
        this.preferencesLoaded = false;
      }
    }

    // Antes de restaurar: el tamaño guardado manda sobre `maxItems` en la carga inicial.
    if (changes['maxItems']) {
      this.effectivePageSize = this.normalizePageSize(this.maxItems);
    }

    if (changes['ordenInicial']?.firstChange && this.ordenInicial) {
      this.sortColumnId = this.ordenInicial.columnId;
      this.sortDirection = this.ordenInicial.direction;
    }

    if (!this.preferencesLoaded && this.persistenceKey) {
      this.restorePreferences();
      this.preferencesLoaded = true;
      if (this.serverSide) {
        queueMicrotask(() => this.emitServerQueryChange());
      }
    }

    if (
      changes['rows'] ||
      changes['maxItems'] ||
      changes['filters'] ||
      changes['totalRowCount'] ||
      changes['resumenServidor']
    ) {
      if (changes['filters']) {
        this.applyInitialFilterValues();
      }
      this.clampCurrentPage();
      this.pruneSelection();
      if (changes['rows'] && this.filaAbiertaPorVer) {
        this.mostrarFilaAbierta();
      }
    }

    if (changes['filaAbierta'] && this.filaAbierta != null) {
      this.llevarAFilaAbierta();
    }

    if (changes['rows'] || changes['loading'] || changes['deferFiltersWhenRowsEmpty']) {
      this.deferAppliedFiltersForEmptyRows();
    }

    if (changes['bulkActionLoading'] && !this.bulkActionLoading) {
      this.activeBulkAction = null;
    }

    if (changes['bulkActionResult'] && this.bulkActionResult) {
      this.handleBulkActionResult(this.bulkActionResult);
    }
  }

  ngDoCheck(): void {
    if (this.filasVisiblesChange.observed) this.avisarFilasVisibles();
  }

  ngOnDestroy(): void {
    window.clearTimeout(this.noticeTimeoutId);
    window.clearTimeout(this.filtroTimeoutId);
  }

  @HostBinding('class')
  get hostClass(): string {
    return `block w-full min-w-0 ${this.className}`.trim();
  }

  get gridCardClass(): string {
    const sized = !!this.normalizeCssSize(this.gridHeight);
    const heightClass = sized ? 'h-full min-h-full' : 'min-h-0';
    return `relative flex ${heightClass} w-full min-w-0 flex-1 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-none ${this.cardClassName}`.trim();
  }

  get gridCardStyle(): Record<string, string> {
    const height = this.normalizeCssSize(this.gridHeight);
    return height ? { height, 'max-height': height } : { 'max-height': 'min(36rem, calc(100vh - 14rem))' };
  }

  get gridBodyStyle(): Record<string, string> {
    return {};
  }

  get pageSize(): number {
    return this.effectivePageSize;
  }

  /** Registros que cumplen los filtros, en todas las páginas. */
  get totalRegistros(): number {
    return this.serverSide ? this.totalRowCount : this.filteredRows.length;
  }

  /** Con el panel, los totales van con punto de miles. */
  cantidad(total: number): string {
    return this.panelFiltros ? miles(total) : String(total);
  }

  get muestraBarra(): boolean {
    if (this.panelFiltros) return !this.sinNada;
    if (!this.showHeader) return false;
    if (this.toolbarLayout !== 'operativa') return this.rows.length > 0 || !!this.title;
    return this.showRefreshAction || !!this.primaryActionLabel || this.totalRegistros > 0;
  }

  /** Hay columnas con total y se tienen todas las filas para sumarlas. */
  get muestraTotales(): boolean {
    return (!this.serverSide || this.totalesCompletos || !!this.resumenServidor) && !this.loading && this.visibleColumns.some((column) => !!column.total);
  }

  totalColumna(column: DataGridColumn<T>): string {
    if (!column.total) return '';
    return this.resumenServidor
      ? (this.resumenServidor.totales[column.id] ?? '')
      : column.total(this.filteredRows);
  }

  /** Con más de dos acciones, una lista ocupa menos que una fila de botones. */
  get accionesMasivasEnLista(): boolean {
    return !this.accionesSeleccion && this.bulkActions.length > 2;
  }

  get accionesMasivas(): DataGridBulkActionOption[] {
    return this.accionesSeleccion?.(this.selectedRows) ?? this.bulkActions;
  }

  aplicarAccionMasivaElegida(): void {
    const accion = this.bulkActions.find((item) => item.id === this.accionMasivaElegida);
    if (accion) {
      this.requestBulkAction(accion);
    }
  }

  get muestraPie(): boolean {
    return this.totalRegistros > 0 && !this.mensajeError;
  }

  /** Con menos registros que la página más chica no hay nada que paginar. */
  get minimoRegistrosPorPagina(): number {
    return Math.min(this.pageSize, ...this.pageSizeOptions);
  }

  /** Filtro que se muestra como pestañas en la barra, si la pantalla lo pide. */
  get filtroPestanas(): DataGridFilter<T> | null {
    return this.filtersEnabled || this.panelFiltros ? (this.filters.find((filter) => filter.presentacion === 'pestanas') ?? null) : null;
  }

  get filtrosDelPanel(): DataGridFilter<T>[] {
    return this.visibleFilters.filter((filter) => filter.presentacion !== 'pestanas');
  }

  /** Se abre solo si un filtro de los ocultos tiene valor: no debe filtrar algo que no se ve. */
  get verTodosLosFiltros(): boolean {
    return (
      this.masFiltros ||
      this.filtrosDelPanel
        .slice(this.filtrosPrincipales)
        .some((filter) => this.hasFilterValue(this.draftFilterValues[filter.id]))
    );
  }

  get filtrosMostrados(): DataGridFilter<T>[] {
    return this.verTodosLosFiltros ? this.filtrosDelPanel : this.filtrosDelPanel.slice(0, this.filtrosPrincipales);
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.totalRegistros / this.pageSize));
  }

  get visibleColumns(): DataGridColumn<T>[] {
    const columns = this.columns.filter((column) => this.visibleColumnIds.has(column.id));
    return columns.length > 0 ? columns : this.columns.slice(0, 1);
  }

  get mobileColumns(): DataGridColumn<T>[] {
    const columns = this.visibleColumns.filter((column) => column.id !== 'acciones');
    const prioritized = columns
      .filter((column) => this.mobileColumnPriority(column) <= 2)
      .sort((left, right) => this.mobileColumnPriority(left) - this.mobileColumnPriority(right));

    return prioritized.length > 0 ? prioritized : columns.slice(0, 4);
  }

  get mobileActionColumn(): DataGridColumn<T> | null {
    return this.visibleColumns.find((column) => column.id === 'acciones') ?? null;
  }

  get shouldFitColumns(): boolean {
    return this.visibleColumns.length <= 5 && !this.visibleColumns.some((column) => this.hasExplicitColumnWidth(column));
  }

  get tableMinWidth(): string {
    const selectionWidth = this.selectable ? 2.75 : 0;
    const columnWidth = this.visibleColumns.reduce((total, column) => total + this.estimatedColumnWidth(column), selectionWidth);
    return `${Math.max(42, Math.min(columnWidth, 96))}rem`;
  }

  get visibleFilters(): DataGridFilter<T>[] {
    if (this.panelFiltros) {
      return this.filters;
    }
    const configuredById = new Map(this.filters.map((f) => [f.id, f] as const));
    const visibleColumnIdSet = new Set(this.visibleColumns.map((c) => c.id));

    const filtersFromColumns: DataGridFilter<T>[] = [];
    const consumedIds = new Set<string>();

    // Orden estable: recorrer columnas en orden declarado, no por visibilidad.
    this.columns.forEach((column) => {
      if (column.id === 'acciones' || !column.field || column.filterable === false) {
        return;
      }

      const isVisible = visibleColumnIdSet.has(column.id);
      const shouldShow = isVisible || column.showFilterWhenHidden === true;
      if (!shouldShow) {
        return;
      }

      const configured = configuredById.get(column.id);
      filtersFromColumns.push(
        configured ??
          ({
            id: column.id,
            label: column.header,
            field: column.field!,
            type: 'text',
            emptyLabel: `Todos`,
          } satisfies DataGridFilter<T>),
      );
      consumedIds.add(column.id);
    });

    // Filtros standalone: los que no calzan con una columna id (orden estable según filters[]).
    const standalone = this.filters.filter((f) => !consumedIds.has(f.id) && !this.columns.some((c) => c.id === f.id));

    // Se muestran en el orden que declara la pantalla; los derivados de columnas van al final.
    const posicion = new Map(this.filters.map((filter, index) => [filter.id, index] as const));
    return [...standalone, ...filtersFromColumns].sort(
      (left, right) =>
        (posicion.get(left.id) ?? this.filters.length) - (posicion.get(right.id) ?? this.filters.length),
    );
  }

  get visibleColumnSpan(): number {
    return Math.max(1, this.visibleColumns.length + (this.selectable ? 1 : 0));
  }

  get exportableVisibleColumns(): DataGridColumn<T>[] {
    return this.visibleColumns.filter((column) => Boolean(column.field));
  }

  get exportableColumns(): DataGridColumn<T>[] {
    const columns = this.exportAllColumns
      ? this.columns.filter((column) => Boolean(column.field))
      : this.exportableVisibleColumns;

    return columns.length > 0 ? columns : this.columns.filter((column) => Boolean(column.field));
  }

  get actualizando(): boolean {
    return !this.loading && !!this.resumenServidor?.actualizando;
  }

  get selectedRows(): T[] {
    if (this.resumenServidor) {
      return [...this.selectedRowKeys].flatMap((key) => this.filasElegidas.get(key) ?? []);
    }
    return this.rows.filter(
      (row, index) =>
        !this.isRowSelectionDisabledFor(row) &&
        this.selectedRowKeys.has(this.rowKey(row, index)),
    );
  }

  get selectablePagedRows(): T[] {
    return this.pagedRows.filter((row) => !this.isRowSelectionDisabledFor(row));
  }

  get allPageRowsSelected(): boolean {
    const selectable = this.selectablePagedRows;
    return (
      selectable.length > 0 &&
      selectable.every((row) => this.selectedRowKeys.has(this.rowKey(row)))
    );
  }

  get somePageRowsSelected(): boolean {
    return this.selectablePagedRows.some((row) => this.selectedRowKeys.has(this.rowKey(row)));
  }

  get hasActiveFilters(): boolean {
    return this.algunFiltroActivo(this.filterValues);
  }

  /** Filtros aplicados que afectan los resultados. */
  get hasActiveAppliedFilters(): boolean {
    return this.hasActiveFilters;
  }

  /** Filtros escritos/seleccionados en pantalla (draft), aún no aplicados. */
  get hasActiveDraftFilters(): boolean {
    return this.algunFiltroActivo(this.draftFilterValues);
  }

  get activeFilterChips(): Array<{ id: string; label: string; value: string }> {
    const chips: Array<{ id: string; label: string; value: string }> = [];

    this.filtrosDelPanel.forEach((filter) => {
      const value = this.filterValues[filter.id];

      if (!this.hasFilterValue(value)) {
        return;
      }

      chips.push({
        id: filter.id,
        label: filter.label,
        value: this.filterDisplayValue(filter, value),
      });
    });

    return chips;
  }

  get shouldShowFilterChipsRow(): boolean {
    if (!this.filtersEnabled) {
      return false;
    }

    switch (this.filterChipsDisplay) {
      case 'never':
        return false;
      case 'always':
        return true;
      case 'whenFiltersHidden':
        return !this.showFilters;
      default:
        return this.showFilters;
    }
  }

  get resolvedEmptyTitle(): string {
    if (this.hasActiveFilters) {
      return this.emptyTitleWhenFiltered;
    }

    return this.emptyTitle;
  }

  get resolvedEmptyDescription(): string {
    if (this.hasActiveFilters) {
      return this.emptyDescriptionWhenFiltered;
    }

    return this.emptyDescription;
  }

  get activeFilterCount(): number {
    return this.visibleFilters.reduce((count, filter) => {
      const value = this.filterValues[filter.id];
      return count + (this.hasFilterValue(value) ? 1 : 0);
    }, 0);
  }

  get headerCountText(): string {
    const count = this.serverSide ? this.totalRowCount : this.filteredRows.length;
    const resultsText = `${count} ${this.headerCountNoun}`;
    if (!this.headerShowActiveFiltersCount || !this.hasActiveFilters) {
      return resultsText;
    }
    const n = this.activeFilterCount;
    const filtrosText = `${n} ${n === 1 ? 'filtro activo' : 'filtros activos'}`;
    return `${resultsText} · ${filtrosText}`;
  }

  get hasPendingFilterChanges(): boolean {
    return this.serializeFilterValues(this.draftFilterValues) !== this.serializeFilterValues(this.filterValues);
  }

  private serializeFilterValues(values: Record<string, DataGridFilterValue>): string {
    const keys = Object.keys(values).sort();
    const normalized = keys.map((key) => {
      const v = values[key];
      if (typeof v === 'string') {
        return [key, v.trim()];
      }
      if (Array.isArray(v)) {
        return [key, v];
      }
      if (typeof v === 'object' && v != null) {
        return [key, { from: v.from?.trim() ?? '', to: v.to?.trim() ?? '' }];
      }
      return [key, ''];
    });
    return JSON.stringify(normalized);
  }

  get pagedRows(): T[] {
    if (this.serverSide) {
      return this.rows;
    }
    const start = (this.currentPage - 1) * this.pageSize;
    return this.sortedRows.slice(start, start + this.pageSize);
  }

  get rangeStart(): number {
    const total = this.serverSide ? this.totalRowCount : this.filteredRows.length;
    return total === 0 ? 0 : (this.currentPage - 1) * this.pageSize + 1;
  }

  get rangeEnd(): number {
    const total = this.serverSide ? this.totalRowCount : this.filteredRows.length;
    return Math.min(this.currentPage * this.pageSize, total);
  }

  get filteredRows(): T[] {
    if (this.serverSide) {
      return this.rows;
    }
    if (this.panelFiltros) {
      return this.analisis.visibles;
    }
    return this.rows.filter((row) =>
      this.visibleFilters.every((filter) => {
        const selected = this.filterValues[filter.id];

        if (!this.hasFilterValue(selected)) {
          return true;
        }

        return this.matchesFilter(row, filter, selected);
      }),
    );
  }

  get sortedRows(): T[] {
    if (this.serverSide) {
      return this.filteredRows;
    }
    const column = this.columns.find((item) => item.id === this.sortColumnId);

    if (!column || !this.isSortable(column)) {
      return this.filteredRows;
    }

    const filas = this.filteredRows;
    const ordenar = () => [...filas].sort((left, right) => {
      const result = this.compareValues(this.rawValue(left, column), this.rawValue(right, column), column);
      return this.sortDirection === 'asc' ? result : -result;
    });
    return this.panelFiltros
      ? this.recordarOrden([filas, column, this.sortDirection], ordenar)
      : ordenar();
  }

  esFilaAbierta(row: T): boolean {
    return this.filaAbierta != null && this.rowKey(row) === this.filaAbierta;
  }

  /** Va a la página de la fila abierta y la deja a la vista, sin mover el foco. */
  private llevarAFilaAbierta(): void {
    if (this.serverSide && !this.resumenServidor) return;
    const indice = this.resumenServidor
      ? this.resumenServidor.claves.indexOf(this.filaAbierta)
      : this.sortedRows.findIndex((row) => this.rowKey(row) === this.filaAbierta);
    if (indice < 0) return;
    this.goToPage(Math.floor(indice / this.pageSize) + 1);
    this.filaAbiertaPorVer =
      this.serverSide && !this.rows.some((row) => this.rowKey(row) === this.filaAbierta);
    this.mostrarFilaAbierta();
  }

  private mostrarFilaAbierta(): void {
    if (this.filaAbiertaPorVer) {
      if (!this.rows.some((row) => this.rowKey(row) === this.filaAbierta)) return;
      this.filaAbiertaPorVer = false;
    }
    afterNextRender(
      () => {
        const filas = this.host.querySelectorAll<HTMLElement>('[data-fila-abierta]');
        const visible = [...filas].find((fila) => fila.offsetParent !== null);
        visible?.scrollIntoView({ block: 'nearest' });
      },
      { injector: this.injector },
    );
  }

  trackPagedRow(index: number, row: T): unknown {
    return this.trackBy(this.absoluteIndex(index), row);
  }

  isRowSelected(row: T): boolean {
    return this.selectedRowKeys.has(this.rowKey(row));
  }

  isRowSelectionDisabledFor(row: T): boolean {
    return this.isRowSelectionDisabled?.(row) ?? false;
  }

  isRowSelectionLockedCheckedFor(row: T): boolean {
    return this.isRowSelectionLockedChecked?.(row) ?? false;
  }

  isRowSelectionCheckboxChecked(row: T): boolean {
    return this.isRowSelectionLockedCheckedFor(row) || this.isRowSelected(row);
  }

  isRowSelectionCheckboxDisabled(row: T): boolean {
    return this.loading || this.isRowSelectionDisabledFor(row);
  }

  toggleRowSelection(row: T, event: Event): void {
    if (this.isRowSelectionDisabledFor(row)) {
      (event.target as HTMLInputElement).checked = this.isRowSelectionCheckboxChecked(row);
      return;
    }

    const checked = (event.target as HTMLInputElement).checked;
    const key = this.rowKey(row);

    if (checked) {
      this.selectedRowKeys.add(key);
      this.filasElegidas.set(key, row);
    } else {
      this.selectedRowKeys.delete(key);
      this.bulkScopeAllFiltered = false;
    }
  }

  togglePageSelection(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;

    this.selectablePagedRows.forEach((row) => {
      const key = this.rowKey(row);

      if (checked) {
        this.selectedRowKeys.add(key);
        this.filasElegidas.set(key, row);
      } else {
        this.selectedRowKeys.delete(key);
      }
    });
    if (!checked) {
      this.bulkScopeAllFiltered = false;
    }
  }

  clearSelection(): void {
    this.selectedRowKeys.clear();
    this.filasElegidas.clear();
    this.bulkScopeAllFiltered = false;
    this.accionMasivaElegida = '';
  }

  // -------------------------------------------------------------------------
  // Selección de universo filtrado (opt-in serverSide, F07b)
  // -------------------------------------------------------------------------

  /** Muestra el enlace "Seleccionar los N del filtro" cuando la página completa está marcada. */
  get canExtendSelectionToAllFiltered(): boolean {
    return (
      this.serverSide &&
      this.bulkSelectAllFiltered &&
      !this.bulkScopeAllFiltered &&
      this.allPageRowsSelected &&
      this.totalRowCount > this.rows.length
    );
  }

  /** Conteo mostrado en la barra masiva y en la confirmación. */
  get bulkSelectionCount(): number {
    return this.bulkScopeAllFiltered ? this.totalRowCount : this.selectedRows.length;
  }

  get bulkBarVisible(): boolean {
    return this.selectable && (this.selectedRows.length > 0 || this.bulkScopeAllFiltered);
  }

  get bulkSelectionSummary(): string {
    if (this.resumenSeleccion && !this.bulkScopeAllFiltered) {
      return this.resumenSeleccion(this.selectedRows);
    }
    const count = this.bulkScopeAllFiltered ? this.bulkSelectionCount : this.selectedRows.length;
    const label = this.selectionLabel.trim() || 'registros';
    const singularLabel = this.singularSelectionLabel(label);

    if (this.bulkScopeAllFiltered) {
      if (count === 1) {
        return `1 ${singularLabel} del filtro actual seleccionado`;
      }
      return `${count} ${label} del filtro actual seleccionados`;
    }

    const ambito = this.selectionOutsideCurrentPage ? 'en varias páginas' : 'en esta página';
    if (count === 1) {
      return `1 ${singularLabel} seleccionado ${ambito}`;
    }

    return `${count} ${label} seleccionados ${ambito}`;
  }

  /** La selección se conserva al cambiar de página: el texto no debe decir «en esta página». */
  get selectionOutsideCurrentPage(): boolean {
    const visibles = new Set(this.pagedRows.map((row) => this.rowKey(row)));
    return this.selectedRows.some((row) => !visibles.has(this.rowKey(row)));
  }

  private singularSelectionLabel(label: string): string {
    if (label.endsWith('iones')) {
      return `${label.slice(0, -5)}ión`;
    }
    if (label.endsWith('es')) {
      return label.slice(0, -2);
    }
    if (label.endsWith('s')) {
      return label.slice(0, -1);
    }
    return label;
  }

  extendSelectionToAllFiltered(): void {
    if (!this.canExtendSelectionToAllFiltered) return;
    this.bulkScopeAllFiltered = true;
  }

  limitSelectionToPage(): void {
    this.bulkScopeAllFiltered = false;
  }

  // -------------------------------------------------------------------------
  // Filas expandibles (opt-in vía @Input() expandableRows + appDataGridRowDetail)
  // -------------------------------------------------------------------------

  /**
   * El feature está activo solo si el consumidor habilita el flag Y proyecta
   * el template de detalle. Sin template no se renderiza el chevron — evita
   * mostrar un botón inerte si alguien activa el flag por error.
   */
  get expansionEnabled(): boolean {
    return this.expandableRows && !!this.rowDetailDirective;
  }

  get rowDetailTemplate(): TemplateRef<DataGridRowDetailContext<T>> | null {
    return this.rowDetailDirective?.template ?? null;
  }

  /** Columna donde se incrusta el chevron cuando `expandAnchorColumnId` es válido. */
  get expandAnchorColumnResolved(): string | null {
    if (!this.expansionEnabled || !this.expandAnchorColumnId?.trim()) {
      return null;
    }
    const id = this.expandAnchorColumnId.trim();
    return this.visibleColumns.some((column) => column.id === id) ? id : null;
  }

  /** Chevron en columna propia (modo legacy). */
  get expandColumnDedicated(): boolean {
    return this.expansionEnabled && !this.expandAnchorColumnResolved;
  }

  /** Chevron inline en columna ancla. */
  get expandColumnMerged(): boolean {
    return !!this.expandAnchorColumnResolved;
  }

  isExpandAnchorColumn(columnId: string): boolean {
    return this.expandColumnMerged && this.expandAnchorColumnResolved === columnId;
  }

  /** Colspan total para la fila de detalle (chevron + selección + columnas). */
  get rowDetailColspan(): number {
    let span = 0;
    if (this.expandColumnDedicated) span += 1;
    if (this.selectable) span += 1;
    span += this.visibleColumns.length;
    return span;
  }

  shouldShowExpandHint(rowIndex: number): boolean {
    return !!this.expandHint?.visible && rowIndex === 0;
  }

  expandHintDismissLabel(): string {
    const label = this.expandHint?.dismissLabel?.trim();
    return label && label.length > 0 ? label : 'Entendido';
  }

  onExpandHintDismiss(event: Event): void {
    event.stopPropagation();
    this.expandHintDismiss.emit();
  }

  isRowExpanded(row: T): boolean {
    return this.expandedRowKeys.has(this.rowExpansionKey(row));
  }

  toggleRowExpansion(row: T, event?: Event): void {
    event?.stopPropagation();
    const key = this.rowExpansionKey(row);
    if (this.expandedRowKeys.has(key)) {
      this.expandedRowKeys.delete(key);
      this.rowExpandToggle.emit({ row, expanded: false });
    } else {
      this.expandedRowKeys.add(key);
      this.rowExpandToggle.emit({ row, expanded: true });
    }
  }

  collapseRowExpansion(row: T): void {
    const key = this.rowExpansionKey(row);
    if (this.expandedRowKeys.delete(key)) {
      this.rowExpandToggle.emit({ row, expanded: false });
    }
  }

  collapseAllExpansions(): void {
    this.expandedRowKeys.clear();
  }

  rowDetailContext(row: T, index: number): DataGridRowDetailContext<T> {
    return {
      $implicit: row,
      row,
      index,
      collapse: () => this.collapseRowExpansion(row),
    };
  }

  /**
   * Elimina del set de expandidos cualquier clave cuya fila ya no esté en el
   * dataset actual. Se invoca desde `pruneSelection()` (ngOnChanges → rows).
   */
  private pruneExpansion(): void {
    if (this.expandedRowKeys.size === 0) return;
    const keysVigentes = new Set(this.rows.map((row) => this.rowExpansionKey(row)));
    for (const key of this.expandedRowKeys) {
      if (!keysVigentes.has(key)) this.expandedRowKeys.delete(key);
    }
  }

  clearNotice(): void {
    window.clearTimeout(this.noticeTimeoutId);
    this.notice = null;
  }

  requestBulkAction(action: DataGridBulkActionOption): void {
    const rows = this.selectedRows;

    if (rows.length === 0 && !this.bulkScopeAllFiltered) {
      return;
    }

    this.closePanels();
    if (action.skipConfirm) {
      this.emitBulkAction(action);
      return;
    }
    this.pendingBulkAction = action;
  }

  confirmBulkAction(): void {
    if (!this.pendingBulkAction) {
      return;
    }

    const action = this.pendingBulkAction;
    this.pendingBulkAction = null;
    this.emitBulkAction(action);
  }

  private emitBulkAction(action: DataGridBulkActionOption): void {
    const rows = this.selectedRows;

    if (rows.length === 0 && !this.bulkScopeAllFiltered) {
      return;
    }

    this.activeBulkAction = action.id;
    this.bulkAction.emit({
      action: action.id,
      rows,
      value: action.value,
      label: action.label,
      scope: this.bulkScopeAllFiltered ? 'all-filtered' : 'page',
    });
  }

  cancelBulkAction(): void {
    this.pendingBulkAction = null;
  }

  get bulkConfirmationVariant(): MessageBoxVariant {
    return this.pendingBulkAction?.tone === 'danger' || this.pendingBulkAction?.tone === 'blocked' ? 'warning' : 'info';
  }

  get bulkConfirmationTitle(): string {
    return this.pendingBulkAction?.confirmTitle ?? `Confirmar cambio a ${this.pendingBulkAction?.label ?? 'estado'}`;
  }

  get bulkConfirmationMessage(): string {
    const accion = this.pendingBulkAction;
    if (!accion) {
      return '';
    }
    const uno = this.bulkSelectionCount === 1;
    const cantidad = `${this.bulkSelectionCount} ${uno ? this.singularSelectionLabel(this.selectionLabel) : this.selectionLabel}`;
    const alcance = this.bulkScopeAllFiltered
      ? `Se aplicará a ${cantidad}: todos los resultados del filtro, no solo la página visible.`
      : this.selectionOutsideCurrentPage
        ? `Se aplicará a ${cantidad}, seleccionados en varias páginas.`
        : `Se aplicará a ${cantidad}.`;
    return accion.confirmMessage ? `${alcance} ${accion.confirmMessage}` : alcance;
  }

  get bulkConfirmationPrimaryLabel(): string {
    return this.pendingBulkAction?.confirmLabel ?? `Aplicar ${this.pendingBulkAction?.label ?? 'estado'}`;
  }

  get bulkConfirmationActions(): MessageBoxAction[] {
    if (!this.pendingBulkAction) {
      return [];
    }
    const danger = this.pendingBulkAction.tone === 'danger' || this.pendingBulkAction.tone === 'blocked';
    return [
      { label: 'Cancelar', value: 'secondary', role: 'secondary', align: 'left' },
      {
        label: this.bulkConfirmationPrimaryLabel,
        value: 'primary',
        role: danger ? 'danger' : 'primary',
        align: 'right',
      },
    ];
  }

  private clearSelectionByContext(message: string): void {
    const hadSelection = this.selectedRowKeys.size > 0;
    this.clearSelection();

    if (!hadSelection) {
      return;
    }

    this.showNotice('Selección limpiada', message, 'info');
  }

  private showNotice(title: string, message: string, variant: DataGridNotice['variant']): void {
    window.clearTimeout(this.noticeTimeoutId);
    this.notice = { title, message, variant };
    this.noticeTimeoutId = window.setTimeout(() => {
      this.notice = null;
    }, 4200);
  }

  private handleBulkActionResult(result: DataGridBulkActionResult<T>): void {
    this.activeBulkAction = null;

    if (result.status === 'success') {
      this.clearSelection();
      this.showNotice(
        'Acción completada',
        result.message || `${result.processed} de ${result.total} ${this.selectionLabel} procesados correctamente.`,
        'success',
      );
      return;
    }

    if (result.status === 'partial') {
      this.clearSelection();
      this.showNotice(
        'Acción completada parcialmente',
        result.message || `${result.processed} de ${result.total} ${this.selectionLabel} procesados correctamente.`,
        'warning',
      );
      return;
    }

    this.showNotice(
      'No se pudo completar la acción',
      result.message || `No se procesaron los ${result.total} ${this.selectionLabel} seleccionados.`,
      'error',
    );
  }

  absoluteIndex(index: number): number {
    return (this.currentPage - 1) * this.pageSize + index;
  }

  cellTemplate(columnId: string): TemplateRef<DataGridCellContext<T>> | null {
    return this.customCells?.find((cell) => cell.columnId === columnId)?.template ?? null;
  }

  get primaryActionMenuTemplate(): TemplateRef<unknown> | null {
    return this.primaryActionMenu?.template ?? null;
  }

  cellContext(row: T, column: DataGridColumn<T>, index: number): DataGridCellContext<T> {
    return {
      $implicit: row,
      row,
      column,
      value: this.rawValue(row, column),
      index,
    };
  }

  formattedValue(row: T, column: DataGridColumn<T>, index: number): string | number {
    const value = this.rawValue(row, column);

    if (column.format) {
      return column.format(value, row, index);
    }

    if (value == null || value === '' || (typeof value === 'number' && Number.isNaN(value))) {
      return '—';
    }

    if (typeof value === 'boolean') {
      return value ? 'Sí' : 'No';
    }

    if (column.type === 'date') {
      return this.formatDisplayDate(value);
    }

    return String(value);
  }

  alignmentHeaderClass(column: DataGridColumn<T>): string {
    return column.align === 'right'
      ? 'text-right'
      : column.align === 'center'
        ? 'text-center'
        : 'text-left';
  }

  alignmentCellClass(column: DataGridColumn<T>): string {
    const align = column.align === 'right'
      ? 'text-right'
      : column.align === 'center'
        ? 'text-center'
        : 'text-left';
    // Cifras con dígitos de ancho fijo para que los montos queden alineados.
    const esCifra = column.align === 'right' || column.type === 'number';
    return esCifra ? `${align} tabular-nums` : align;
  }

  /**
   * En tableta no caben todas las columnas y el dato principal queda fijo junto a Acciones. Con
   * tres o más destacadas se fija solo la última, para que el resto de la fila se alcance a ver.
   */
  claseFija(column: DataGridColumn<T>): string {
    if (!column.destacada || this.shouldFitColumns) return '';
    const destacadas = this.visibleColumns.filter((c) => c.destacada);
    const desdeElFinal = destacadas.length - destacadas.findIndex((c) => c.id === column.id);
    if (desdeElFinal > (destacadas.length > 2 ? 1 : 2)) return '';
    return `data-grid-fija data-grid-fija--${desdeElFinal}`;
  }

  /** La barra solo trae «Actualizar»: en celular no necesita una fila propia. */
  get soloActualizar(): boolean {
    return (
      !this.panelFiltros &&
      !this.filtroBusqueda &&
      !(this.filtersEnabled && this.filtrosDelPanel.length > 0) &&
      !this.showExportAction &&
      !this.primaryActionLabel
    );
  }

  columnSizingStyle(column: DataGridColumn<T>): Record<string, string> {
    const width = this.normalizeCssSize(column.width ?? '');
    const minWidth = this.normalizeCssSize(column.minWidth ?? '');

    if (this.shouldFitColumns) {
      return width ? { width } : {};
    }

    return {
      width: width || `${this.estimatedColumnWidth(column)}rem`,
      'min-width': minWidth || `${this.estimatedColumnWidth(column)}rem`,
    };
  }

  irAPaso(paso: 'primera' | 'anterior' | 'siguiente' | 'ultima'): void {
    if (paso === 'primera') this.firstPage();
    else if (paso === 'anterior') this.previousPage();
    else if (paso === 'siguiente') this.nextPage();
    else this.lastPage();
  }

  previousPage(): void {
    this.goToPage(this.currentPage - 1);
  }

  nextPage(): void {
    this.goToPage(this.currentPage + 1);
  }

  firstPage(): void {
    this.goToPage(1);
  }

  lastPage(): void {
    this.goToPage(this.totalPages);
  }

  confirmOperativaPageInput(): void {
    const page = Number(this.pageInput);

    if (!Number.isInteger(page) || page < 1 || page > this.totalPages) {
      this.pageInput = String(this.currentPage);
      return;
    }

    this.goToPage(page);
  }

  updatePageSize(event: Event): void {
    this.effectivePageSize = this.normalizePageSize((event.target as HTMLSelectElement).value);
    this.currentPage = 1;
    this.pageInput = '1';
    this.persistPreferences();
    if (this.serverSide) {
      this.emitServerQueryChange();
    }
  }

  filterOptionCount(option: string | { label: string; value: string; count?: number }): number | null {
    return typeof option === 'string' ? null : (option.count ?? null);
  }

  /** Cambiar de pestaña conserva los demás filtros. */
  elegirPestana(filter: DataGridFilter<T>, value: string): void {
    this.draftFilterValues = { ...this.draftFilterValues, [filter.id]: value };
    this.applyFilters();
  }

  filterOptionValue(option: string | { label: string; value: string }): string {
    return typeof option === 'string' ? option : option.value;
  }

  filterOptionLabel(option: string | { label: string; value: string }): string {
    return typeof option === 'string' ? option : option.label;
  }

  filterTextValue(filter: DataGridFilter<T>): string {
    const value = this.draftFilterValues[filter.id];
    return typeof value === 'string' ? value : '';
  }

  filterDateRangeValue(filter: DataGridFilter<T>, bound: keyof DataGridDateRangeValue): string {
    const value = this.draftFilterValues[filter.id];
    return typeof value === 'object' && value != null && !Array.isArray(value) ? value[bound] ?? '' : '';
  }

  emptyFilterLabel(filter: DataGridFilter<T>): string {
    return filter.emptyLabel ?? 'Todo';
  }

  filterPlaceholder(filter: DataGridFilter<T>): string {
    return filter.placeholder ?? `Buscar ${filter.label.toLowerCase()}`;
  }

  removeFilterChip(filterId: string): void {
    const filter = this.filters.find((item) => item.id === filterId);

    this.filterValues = {
      ...this.filterValues,
      [filterId]: this.emptyFilterValue(filter),
    };
    this.draftFilterValues = {
      ...this.draftFilterValues,
      [filterId]: this.emptyFilterValue(filter),
    };
    this.currentPage = 1;
    this.pageInput = '1';
    this.clearSelectionByContext('La selección se limpió porque cambio el contexto filtrado.');
    this.persistPreferences();
    if (this.serverSide) {
      this.emitServerQueryChange();
    }
  }

  private clearFilterById(filterId: string): void {
    const filter = this.filters.find((item) => item.id === filterId);
    this.filterValues = {
      ...this.filterValues,
      [filterId]: this.emptyFilterValue(filter),
    };
    this.draftFilterValues = {
      ...this.draftFilterValues,
      [filterId]: this.emptyFilterValue(filter),
    };
    this.currentPage = 1;
    this.pageInput = '1';
    this.clearSelectionByContext('La selección se limpió porque se oculto una columna con filtro activo.');
  }

  clearAllFilters(): void {
    // Siempre hay una pestaña elegida: al limpiar se vuelve a la inicial.
    const pestanas = this.filtroPestanas;
    this.filterValues = pestanas?.initialValue !== undefined ? { [pestanas.id]: pestanas.initialValue } : {};
    this.draftFilterValues = { ...this.filterValues };
    this.currentPage = 1;
    this.pageInput = '1';
    this.clearSelectionByContext('La selección se limpió porque se quitaron los filtros.');
    this.persistPreferences();
    if (this.serverSide) {
      this.emitServerQueryChange();
    }
  }

  updateFilterValue(filter: DataGridFilter<T>, event: Event): void {
    this.draftFilterValues = {
      ...this.draftFilterValues,
      [filter.id]: (event.target as HTMLInputElement | HTMLSelectElement).value,
    };
    this.programarFiltros(event.type === 'input' ? 300 : 0);
  }

  updateFilterModelValue(filter: DataGridFilter<T>, value: string): void {
    this.draftFilterValues = {
      ...this.draftFilterValues,
      [filter.id]: value,
    };
    this.programarFiltros(0);
  }

  updateDateRangeFilterValue(filter: DataGridFilter<T>, bound: keyof DataGridDateRangeValue, valueOrEvent: string | Event): void {
    const currentValue = this.draftFilterValues[filter.id];
    const rangeValue =
      typeof currentValue === 'object' && currentValue != null && !Array.isArray(currentValue)
        ? currentValue
        : this.emptyFilterValue(filter);
    const value = typeof valueOrEvent === 'string' ? valueOrEvent : (valueOrEvent.target as HTMLInputElement).value;

    this.draftFilterValues = {
      ...this.draftFilterValues,
      [filter.id]: {
        ...(typeof rangeValue === 'object' && rangeValue != null ? rangeValue : {}),
        [bound]: value,
      },
    };
    this.programarFiltros(0);
  }

  /** Filtra solo, sin botón: al elegir una opción o al dejar de escribir. */
  private programarFiltros(espera: number): void {
    window.clearTimeout(this.filtroTimeoutId);
    const aplicar = () => {
      // Un rango a medio escribir se avisa bajo el campo; se filtra cuando queda bien.
      if (!this.hasPendingFilterChanges || this.visibleFilters.some((f) => this.isInvalidDateRangeFilter(f))) return;
      this.applyFilters();
      this.cdr.markForCheck();
    };
    if (espera === 0) aplicar();
    else this.filtroTimeoutId = window.setTimeout(aplicar, espera);
  }

  applyFilters(): void {
    window.clearTimeout(this.filtroTimeoutId);
    if (this.visibleFilters.some((filter) => this.isInvalidDateRangeFilter(filter))) {
      this.showNotice(
        'Rango inválido',
        'Revise el filtro de fecha: “Hasta” no puede ser menor que “Desde”.',
        'error',
      );
      return;
    }
    this.filterValues = { ...this.draftFilterValues };
    this.currentPage = 1;
    this.pageInput = '1';
    this.clearSelectionByContext('La selección se limpió porque cambio el contexto filtrado.');
    this.persistPreferences();
    if (this.serverSide) {
      this.emitServerQueryChange();
    }
  }

  dateFilterMin(filter: DataGridFilter<T>): string {
    return filter.min?.trim() ? String(filter.min).trim() : '';
  }

  dateFilterMax(filter: DataGridFilter<T>): string {
    const configured = filter.max?.trim() ? String(filter.max).trim() : '';
    const today = this.toIsoDate(new Date());
    const withFutureGuard = filter.disallowFuture ? today : '';

    if (configured && withFutureGuard) {
      return configured < withFutureGuard ? configured : withFutureGuard;
    }
    return configured || withFutureGuard;
  }

  rangeBoundMin(filter: DataGridFilter<T>, bound: keyof DataGridDateRangeValue): string {
    if (!this.isDateRangeFilter(filter)) {
      return '';
    }
    if (bound === 'to') {
      return this.filterDateRangeValue(filter, 'from');
    }
    return this.dateFilterMin(filter);
  }

  rangeBoundMax(filter: DataGridFilter<T>, bound: keyof DataGridDateRangeValue): string {
    if (!this.isDateRangeFilter(filter)) {
      return this.dateFilterMax(filter);
    }
    if (bound === 'from') {
      const to = this.filterDateRangeValue(filter, 'to');
      const max = this.dateFilterMax(filter);
      if (to && max) {
        return to < max ? to : max;
      }
      return to || max;
    }
    return this.dateFilterMax(filter);
  }

  isInvalidDateRangeFilter(filter: DataGridFilter<T>): boolean {
    if (!this.isDateRangeFilter(filter)) {
      return false;
    }
    const value = this.draftFilterValues[filter.id];
    if (typeof value !== 'object' || value == null || Array.isArray(value)) {
      return false;
    }
    const from = value.from?.trim() ?? '';
    const to = value.to?.trim() ?? '';
    return Boolean(from && to && to < from);
  }

  hasDateRangeValue(filter: DataGridFilter<T>): boolean {
    const value = this.draftFilterValues[filter.id];
    if (typeof value !== 'object' || value == null || Array.isArray(value)) {
      return false;
    }
    return Boolean(value.from?.trim() || value.to?.trim());
  }

  clearDateRangeFilter(filter: DataGridFilter<T>): void {
    if (!this.isDateRangeFilter(filter)) {
      return;
    }
    this.draftFilterValues = {
      ...this.draftFilterValues,
      [filter.id]: {},
    };
  }

  filterOptions(filter: DataGridFilter<T>): Array<string | { label: string; value: string; count?: number }> {
    if (filter.options) {
      return filter.options;
    }

    return [...new Set(this.rows.map((row) => String(row[filter.field] ?? '')).filter(Boolean))].sort((left, right) =>
      left.localeCompare(right, 'es', { sensitivity: 'base' }),
    );
  }

  filterDisplayValue(filter: DataGridFilter<T>, value: DataGridFilterValue): string {
    if (this.isDateRangeFilter(filter)) {
      const range = typeof value === 'object' && value != null && !Array.isArray(value) ? value : {};
      const from = range.from ? this.formatFilterDateValue(range.from) : '...';
      const to = range.to ? this.formatFilterDateValue(range.to) : '...';
      return `${from} - ${to}`;
    }

    if (filter.type === 'multiple' || filter.type === 'number-range') {
      return textoFiltro(filter, value, opcionesDe(filter, this.rows));
    }

    if (typeof value !== 'string') {
      return '';
    }

    if (this.isDateFilter(filter)) {
      return this.formatFilterDateValue(value);
    }

    const option = this.filterOptions(filter).find((item) => this.filterOptionValue(item) === value);
    return option ? this.filterOptionLabel(option) : value;
  }

  isSelectFilter(filter: DataGridFilter<T>): boolean {
    return filter.type === 'select' || Boolean(filter.options?.length);
  }

  isDateFilter(filter: DataGridFilter<T>): boolean {
    return filter.type === 'date';
  }

  isDateRangeFilter(filter: DataGridFilter<T>): boolean {
    return filter.type === 'date-range';
  }

  goToPage(page: number): void {
    const prev = this.currentPage;
    this.currentPage = this.normalizePage(page);
    this.pageInput = String(this.currentPage);
    if (this.serverSide && prev !== this.currentPage) {
      this.emitServerQueryChange();
    }
  }

  private emitServerQueryChange(): void {
    if (!this.serverSide) {
      return;
    }
    this.serverQueryChange.emit({
      page: this.currentPage,
      pageSize: this.pageSize,
      filterValues: { ...this.filterValues },
      ...(this.resumenServidor
        ? {
            orden: this.sortColumnId
              ? { columnId: this.sortColumnId, direction: this.sortDirection }
              : null,
          }
        : {}),
    });
  }

  toggleExportPanel(): void {
    if (this.showExportPanel) {
      this.showExportPanel = false;
      return;
    }

    this.showColumnPanel = false;
    this.showExportPanel = true;
  }

  toggleExportColumns(event: Event): void {
    this.exportAllColumns = (event.target as HTMLInputElement).checked;
  }

  exportPageRows(): void {
    this.emitExport('page', this.pagedRows);
  }

  exportSelectedRows(): void {
    this.emitExport('selected', this.selectedRows);
  }

  exportFilteredRows(): void {
    this.emitExport('filtered', this.filteredRows);
  }

  private emitExport(scope: DataGridExportScope, rows: T[]): void {
    if (rows.length === 0) {
      return;
    }

    this.exportRows.emit({
      scope,
      rows,
      columns: this.exportableColumns,
      includeHiddenColumns: this.exportAllColumns,
    });
    this.showExportPanel = false;
  }

  closePanels(): void {
    this.showColumnPanel = false;
    this.showExportPanel = false;
  }

  updatePageInput(event: Event): void {
    this.pageInput = (event.target as HTMLInputElement).value;
  }

  toggleColumnPanel(): void {
    this.showExportPanel = false;
    this.showColumnPanel = !this.showColumnPanel;
  }

  onColumnVisibilityChange(columnId: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    if (checked === this.isColumnVisible(columnId)) return;
    this.toggleColumn(columnId);
  }

  get visibleColumnsSummary(): string {
    return `${this.visibleColumnIds.size} de ${this.columns.length} visibles`;
  }

  isColumnVisible(columnId: string): boolean {
    return this.visibleColumnIds.has(columnId);
  }

  isColumnFixed(column: DataGridColumn<T>): boolean {
    return column.hideable === false || this.columns[0]?.id === column.id;
  }

  isLastVisibleColumn(columnId: string): boolean {
    return this.visibleColumnIds.has(columnId) && this.visibleColumnIds.size <= 1;
  }

  toggleColumn(columnId: string): void {
    const column = this.columns.find((item) => item.id === columnId);

    if (!column || this.isColumnFixed(column)) {
      return;
    }

    if (this.visibleColumnIds.has(columnId)) {
      if (this.visibleColumnIds.size <= 1) {
        return;
      }

      this.visibleColumnIds.delete(columnId);
      // Si el filtro depende de la columna y no debe mantenerse oculto, limpiar.
      if (!this.panelFiltros && column.filterable !== false && column.showFilterWhenHidden !== true) {
        this.clearFilterById(columnId);
      }
      this.persistPreferences();
      return;
    }

    this.visibleColumnIds.add(columnId);
    this.persistPreferences();
  }

  showAllColumns(): void {
    this.visibleColumnIds = new Set(this.columns.map((column) => column.id));
    this.persistPreferences();
  }

  restoreDefaultColumns(): void {
    this.visibleColumnIds = new Set(this.defaultVisibleColumnIds());
    this.persistPreferences();
  }

  isSortable(column: DataGridColumn<T>): boolean {
    return column.sortable !== false && Boolean(column.field);
  }

  toggleSort(column: DataGridColumn<T>): void {
    if (!this.isSortable(column)) {
      return;
    }

    if (this.sortColumnId === column.id) {
      this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortColumnId = column.id;
      this.sortDirection = 'asc';
    }

    this.currentPage = 1;
    this.pageInput = '1';
    this.persistPreferences();
    if (this.resumenServidor) this.emitServerQueryChange();
  }

  sortIcon(column: DataGridColumn<T>) {
    if (this.sortColumnId !== column.id) {
      return this.sortNeutralIcon;
    }

    return this.sortDirection === 'asc' ? this.sortAscIcon : this.sortDescIcon;
  }

  sortAriaValue(column: DataGridColumn<T>): 'ascending' | 'descending' | 'none' {
    if (this.sortColumnId !== column.id) {
      return 'none';
    }

    return this.sortDirection === 'asc' ? 'ascending' : 'descending';
  }

  private rawValue(row: T, column: DataGridColumn<T>): unknown {
    return column.field ? row[column.field] : '';
  }

  private hasExplicitColumnWidth(column: DataGridColumn<T>): boolean {
    return Boolean(column.width || column.minWidth || column.widthClass?.includes('min-w-') || column.widthClass?.includes('w-'));
  }

  private estimatedColumnWidth(column: DataGridColumn<T>): number {
    if (column.id === 'acciones' || !column.field) {
      return 6;
    }

    if (column.width) {
      return this.cssSizeToRem(column.width) ?? 9;
    }

    if (column.minWidth) {
      return this.cssSizeToRem(column.minWidth) ?? 9;
    }

    if (column.type === 'number') {
      return 7.5;
    }

    if (column.type === 'date') {
      return 8;
    }

    return Math.max(8, Math.min(14, column.header.length * 0.62 + 4));
  }

  private cssSizeToRem(value: string): number | null {
    const normalized = value.trim();

    if (!normalized) {
      return null;
    }

    if (normalized.endsWith('rem')) {
      return Number.parseFloat(normalized);
    }

    if (normalized.endsWith('px')) {
      return Number.parseFloat(normalized) / 16;
    }

    return null;
  }

  private mobileColumnPriority(column: DataGridColumn<T>): number {
    if (column.priorityResponsive === 'primary') {
      return 1;
    }

    if (column.priorityResponsive === 'secondary') {
      return 2;
    }

    if (column.priorityResponsive === 'tertiary') {
      return 3;
    }

    if (typeof column.priorityResponsive === 'number') {
      return column.priorityResponsive;
    }

    const visibleIndex = this.visibleColumns.findIndex((item) => item.id === column.id);
    return visibleIndex >= 0 ? visibleIndex + 1 : 99;
  }

  private compareValues(left: unknown, right: unknown, column: DataGridColumn<T>): number {
    if (left == null && right == null) {
      return 0;
    }

    if (left == null) {
      return -1;
    }

    if (right == null) {
      return 1;
    }

    const type = column.type ?? this.inferColumnType(left, right);

    if (type === 'number') {
      return Number(left) - Number(right);
    }

    if (type === 'date') {
      return this.toDateTime(left) - this.toDateTime(right);
    }

    return ORDEN_TEXTO.compare(String(left), String(right));
  }

  private inferColumnType(left: unknown, right: unknown): DataGridColumnType {
    if (typeof left === 'number' || typeof right === 'number') {
      return 'number';
    }

    if (this.isDateLike(left) && this.isDateLike(right)) {
      return 'date';
    }

    return 'text';
  }

  private isDateLike(value: unknown): boolean {
    return typeof value === 'string' && Number.isFinite(this.toDateTime(value));
  }

  private toDateTime(value: unknown): number {
    if (typeof value !== 'string') {
      return Number.NaN;
    }

    const chileDateMatch = value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);

    if (chileDateMatch) {
      const [, day, month, year] = chileDateMatch;
      return new Date(Number(year), Number(month) - 1, Number(day)).getTime();
    }

    return new Date(value).getTime();
  }

  private toIsoDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private normalizePageSize(value: unknown): number {
    return Math.max(1, Math.floor(Number(value) || 1));
  }

  private normalizeCssSize(value: string | number): string {
    if (typeof value === 'number') {
      return Number.isFinite(value) && value > 0 ? `${value}px` : '';
    }

    return value.trim();
  }

  /** La pestaña inicial es la vista normal del listado, no un filtro puesto por el usuario. */
  private algunFiltroActivo(valores: Record<string, DataGridFilterValue>): boolean {
    const pestanas = this.filtroPestanas;
    return Object.entries(valores).some(
      ([id, valor]) => this.hasFilterValue(valor) && !(id === pestanas?.id && valor === pestanas.initialValue),
    );
  }

  private hasFilterValue(value: DataGridFilterValue | undefined): boolean {
    if (typeof value === 'string') {
      return value.trim().length > 0;
    }

    if (!value) {
      return false;
    }

    if (Array.isArray(value)) {
      return value.length > 0;
    }

    return Boolean(value.from?.trim() || value.to?.trim());
  }

  private emptyFilterValue(filter?: DataGridFilter<T>): DataGridFilterValue {
    if (filter?.type === 'multiple') {
      return [];
    }
    return filter?.type === 'date-range' || filter?.type === 'number-range' ? {} : '';
  }

  private applyInitialFilterValues(): void {
    const nextFilterValues = { ...this.filterValues };
    const nextDraftFilterValues = { ...this.draftFilterValues };

    this.visibleFilters.forEach((filter) => {
      if (
        filter.initialValue !== undefined &&
        nextFilterValues[filter.id] === undefined &&
        nextDraftFilterValues[filter.id] === undefined
      ) {
        nextFilterValues[filter.id] = filter.initialValue;
        nextDraftFilterValues[filter.id] = filter.initialValue;
      }
    });

    this.filterValues = nextFilterValues;
    this.draftFilterValues = nextDraftFilterValues;
  }

  private deferAppliedFiltersForEmptyRows(): void {
    if (
      !this.deferFiltersWhenRowsEmpty ||
      this.loading ||
      this.rows.length > 0 ||
      !this.hasActiveAppliedFilters
    ) {
      return;
    }

    this.filterValues = {};
    this.currentPage = 1;
    this.pageInput = '1';
  }

  private matchesFilter(row: T, filter: DataGridFilter<T>, selected: DataGridFilterValue): boolean {
    if (filter.predicate) {
      return filter.predicate(row, selected);
    }

    if (filter.type === 'multiple') {
      return coincideMultiple(row, filter, selected);
    }

    const value = row[filter.field];

    if (filter.type === 'number-range') {
      return coincideRangoNumerico(value, selected);
    }

    if (this.isSelectFilter(filter)) {
      return String(value ?? '') === String(selected ?? '');
    }

    if (this.isDateRangeFilter(filter)) {
      return this.matchesDateRangeFilter(value, selected);
    }

    if (this.isDateFilter(filter)) {
      return this.matchesDateFilter(value, selected, filter.operator);
    }

    return this.matchesTextFilter(String(value ?? ''), selected, filter);
  }

  private matchesTextFilter(value: string, selected: DataGridFilterValue, filter: DataGridFilter<T>): boolean {
    if (typeof selected !== 'string') {
      return true;
    }

    const normalizedValue = this.normalizeFilterText(value, filter.normalize);
    const normalizedSelected = this.normalizeFilterText(selected, filter.normalize);

    if (!normalizedSelected) {
      return true;
    }

    if (filter.matchMode === 'tokens') {
      const tokens = normalizedSelected.split(' ').filter(Boolean);
      return tokens.every((token) => normalizedValue.includes(token));
    }

    switch (filter.operator) {
      case 'equals':
        return normalizedValue === normalizedSelected;
      case 'startsWith':
        return normalizedValue.startsWith(normalizedSelected);
      case 'endsWith':
        return normalizedValue.endsWith(normalizedSelected);
      default:
        return normalizedValue.includes(normalizedSelected);
    }
  }

  private matchesDateFilter(value: unknown, selected: DataGridFilterValue, operator: DataGridFilterOperator | undefined): boolean {
    if (typeof selected !== 'string') {
      return true;
    }

    const valueTime = this.toDateTime(value);
    const selectedTime = this.toDateTime(selected);

    if (!Number.isFinite(valueTime) || !Number.isFinite(selectedTime)) {
      return false;
    }

    const valueDate = this.normalizeDateBoundary(valueTime, 'start');
    const selectedDate = this.normalizeDateBoundary(selectedTime, 'start');

    switch (operator) {
      case 'before':
        return valueDate < selectedDate;
      case 'after':
        return valueDate > selectedDate;
      default:
        return valueDate === selectedDate;
    }
  }

  private matchesDateRangeFilter(value: unknown, selected: DataGridFilterValue): boolean {
    if (typeof selected !== 'object' || selected == null || Array.isArray(selected)) {
      return true;
    }

    const valueTime = this.toDateTime(value);

    if (!Number.isFinite(valueTime)) {
      return false;
    }

    const from = selected.from ? this.normalizeDateBoundary(this.toDateTime(selected.from), 'start') : Number.NEGATIVE_INFINITY;
    const to = selected.to ? this.normalizeDateBoundary(this.toDateTime(selected.to), 'end') : Number.POSITIVE_INFINITY;

    return valueTime >= from && valueTime <= to;
  }

  private normalizeFilterText(value: string, mode: DataGridFilterNormalization = 'text'): string {
    if (mode === 'none') {
      return value.trim().replace(/\s+/g, ' ');
    }

    if (mode === 'rut') {
      return value.replace(/[^0-9kK]/g, '').toLowerCase();
    }

    return this.normalizeText(value);
  }

  private normalizeDateBoundary(timestamp: number, bound: 'start' | 'end'): number {
    const date = new Date(timestamp);

    if (bound === 'start') {
      date.setHours(0, 0, 0, 0);
      return date.getTime();
    }

    date.setHours(23, 59, 59, 999);
    return date.getTime();
  }

  private formatFilterDateValue(value: string): string {
    const timestamp = this.toDateTime(value);

    if (!Number.isFinite(timestamp)) {
      return value;
    }

    return this.formatDateTime(timestamp);
  }

  private formatDisplayDate(value: unknown): string {
    const timestamp = this.toDateTime(value);

    if (!Number.isFinite(timestamp)) {
      return String(value ?? '—');
    }

    return this.formatDateTime(timestamp);
  }

  private formatDateTime(timestamp: number): string {
    return new Intl.DateTimeFormat('es-CL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    })
      .format(new Date(timestamp))
      .replaceAll('/', '-');
  }

  private normalizeText(value: string): string {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');
  }

  private rowKey(row: T, fallbackIndex = this.rows.indexOf(row)): unknown {
    return this.trackBy(fallbackIndex, row);
  }

  private pruneSelection(): void {
    if (this.resumenServidor) {
      this.conservarSeleccionDelResultado(this.resumenServidor.claves);
      return;
    }
    const availableKeys = new Set(this.rows.map((row, index) => this.rowKey(row, index)));
    this.selectedRowKeys = new Set(
      [...this.selectedRowKeys].filter((key) => {
        if (!availableKeys.has(key)) return false;
        const row = this.rows.find((item, index) => this.rowKey(item, index) === key);
        return row != null && !this.isRowSelectionDisabledFor(row);
      }),
    );
    // Con el panel de filtros, quien deja de cumplirlos al recargar sale también de la selección:
    // una acción de grupo no debe alcanzar a quien no se ve.
    if (this.panelFiltros && !this.serverSide && this.selectedRowKeys.size > 0) {
      const visibles = new Set(this.filteredRows);
      const claves = new Set(
        this.rows.flatMap((row, i) => (visibles.has(row) ? [this.rowKey(row, i)] : [])),
      );
      this.selectedRowKeys = new Set([...this.selectedRowKeys].filter((key) => claves.has(key)));
    }
    this.pruneExpansion();
  }

  private persistPreferences(): void {
    if (!this.persistenceKey) {
      return;
    }

    localStorage.setItem(
      this.persistenceKey,
      JSON.stringify({
        filterValues: this.filterValues,
        pageSize: this.effectivePageSize,
        sortColumnId: this.sortColumnId,
        sortDirection: this.sortDirection,
        visibleColumnIds: [...this.visibleColumnIds],
      }),
    );
  }

  /** Queda elegido quien sigue en el resultado, esté o no en esta página, con sus datos al día. */
  private conservarSeleccionDelResultado(claves: readonly unknown[]): void {
    if (this.selectedRowKeys.size === 0) return;
    const resultado = new Set(claves);
    this.selectedRowKeys = new Set([...this.selectedRowKeys].filter((key) => resultado.has(key)));
    for (const key of [...this.filasElegidas.keys()]) {
      if (!this.selectedRowKeys.has(key)) this.filasElegidas.delete(key);
    }
    this.rows.forEach((row, i) => {
      const key = this.rowKey(row, i);
      if (this.selectedRowKeys.has(key)) this.filasElegidas.set(key, row);
    });
  }

  private restorePreferences(): void {
    const rawPreferences = localStorage.getItem(this.persistenceKey);

    if (!rawPreferences) {
      return;
    }

    try {
      const preferences = JSON.parse(rawPreferences) as Partial<{
        filterValues: Record<string, DataGridFilterValue>;
        pageSize: number;
        sortColumnId: string;
        sortDirection: DataGridSortDirection;
        visibleColumnIds: string[];
      }>;

      this.filterValues = preferences.filterValues ?? this.filterValues;
      this.draftFilterValues = { ...this.filterValues };
      this.effectivePageSize = this.normalizePageSize(preferences.pageSize ?? this.effectivePageSize);
      this.sortColumnId = preferences.sortColumnId ?? '';
      this.sortDirection = preferences.sortDirection ?? 'asc';

      if (preferences.visibleColumnIds?.length) {
        const availableIds = new Set(this.columns.map((column) => column.id));
        this.visibleColumnIds = new Set([
          ...this.fixedColumnIds(),
          ...preferences.visibleColumnIds.filter((id) => availableIds.has(id)),
        ]);
      }
    } catch {
      localStorage.removeItem(this.persistenceKey);
    }
  }

  private syncVisibleColumns(): void {
    const availableIds = new Set(this.columns.map((column) => column.id));
    const previousVisibleIds = [...this.visibleColumnIds].filter((id) => availableIds.has(id));

    this.visibleColumnIds = new Set(
      previousVisibleIds.length > 0
        ? [...this.fixedColumnIds(), ...previousVisibleIds]
        : this.defaultVisibleColumnIds(),
    );
    // Mantener valores solo para filtros efectivamente visibles (evita filtros fantasma).
    const allowedFilterIds = new Set(this.visibleFilters.map((f) => f.id));
    this.draftFilterValues = Object.fromEntries(
      Object.entries(this.draftFilterValues).filter(([id]) => allowedFilterIds.has(id)),
    );
    this.filterValues = Object.fromEntries(
      Object.entries(this.filterValues).filter(([id]) => allowedFilterIds.has(id)),
    );
  }

  private fixedColumnIds(): string[] {
    return this.columns.filter((column) => this.isColumnFixed(column)).map((column) => column.id);
  }

  private defaultVisibleColumnIds(): string[] {
    return this.columns
      .filter((column) => column.visible !== false || this.isColumnFixed(column))
      .map((column) => column.id);
  }

  private clampCurrentPage(): void {
    this.currentPage = this.normalizePage(this.currentPage);
    this.pageInput = String(this.currentPage);
  }

  private normalizePage(page: number): number {
    if (!Number.isFinite(page)) {
      return 1;
    }

    return Math.min(Math.max(1, Math.floor(page)), this.totalPages);
  }

  // -------------------------------------------------------------------------
  // Panel de filtros (opt-in `panelFiltros`)
  // -------------------------------------------------------------------------

  get filtroBusqueda(): DataGridFilter<T> | null {
    return this.panelFiltros ? (this.filters.find(esBusqueda) ?? null) : null;
  }

  /** Los del panel: todos menos la búsqueda y las pestañas. */
  get filtrosPanel(): DataGridFilter<T>[] {
    return this.recordarFiltros([this.filters], () =>
      this.filters.filter((f) => f !== this.filtroBusqueda && f.presentacion !== 'pestanas'),
    );
  }

  get analisis(): AnalisisFilas<T> {
    return this.recordarAnalisis([this.rows, this.rows.length, this.filters, this.filterValues], () => {
      const delPanel = this.filtrosPanel;
      const fijos = this.filters.filter((f) => !delPanel.includes(f));
      return analizarFilas(this.rows, fijos, delPanel, this.filterValues, this.coincideFila);
    });
  }

  /** En modo servidor `rows` trae una sola página: solo sirven las opciones declaradas. */
  get opcionesPanel(): ReadonlyMap<string, readonly OpcionFiltro[]> {
    const rows = this.serverSide ? null : this.rows;
    return this.recordarOpciones(
      [rows, rows?.length, this.filters],
      () => new Map(this.filtrosPanel.map((f) => [f.id, opcionesDe(f, rows ?? [])])),
    );
  }

  get etiquetas(): EtiquetaFiltro[] {
    return this.recordarEtiquetas([this.filterValues, this.opcionesPanel], () =>
      etiquetasPuestas(this.filtrosPanel, this.filterValues, this.opcionesPanel),
    );
  }

  get botonesPrincipales(): { id: string; label: string; puesto: boolean }[] {
    return this.filtrosPanel
      .slice(0, this.filtrosPrincipales)
      .map(({ id, label }) => ({ id, label, puesto: filtroPuesto(this.filterValues[id]) }));
  }

  get textoBusqueda(): string {
    const id = this.filtroBusqueda?.id;
    return id ? (comoLista(this.filterValues[id])[0]?.trim() ?? '') : '';
  }

  private get sinFilas(): boolean {
    if (this.resumenServidor) return this.resumenServidor.sinFilas;
    return this.serverSide ? this.totalRowCount === 0 && !this.hasActiveFilters : this.rows.length === 0;
  }

  get casoVacio(): DataGridCasoVacio | null {
    if (!this.panelFiltros || this.loading) return null;
    if (!this.mensajeError && this.filteredRows.length > 0) return null;
    // Mientras llega la respuesta, el recuadro sigue hablando de lo que se ve.
    if (this.actualizando && !this.mensajeError) return this.ultimoCasoVacio;
    this.ultimoCasoVacio = this.resolverCasoVacio();
    return this.ultimoCasoVacio;
  }

  /** Filas que vuelven al quitar cada filtro; `null` si no se sabe. */
  private get vuelven(): Readonly<Record<string, number>> | null {
    if (this.serverSide) return this.resumenServidor?.fueraSoloPor ?? null;
    return vuelvenAlQuitar(this.analisis);
  }

  private resolverCasoVacio(): DataGridCasoVacio {
    const vuelven = this.vuelven;
    return casoSinDatos({
      nombre: this.sustantivo,
      error: this.mensajeError,
      busqueda: this.textoBusqueda,
      puestos: this.etiquetas,
      quitar: vuelven && filtroAQuitar(vuelven),
      sinFiltros: this.serverSide
        ? (this.resumenServidor?.sinFiltros ?? null)
        : this.analisis.sinFiltros,
      propio: this.mensajeError ? null : this.pedirCasoPropio(),
      inicial: this.vacioInicial ?? { titulo: this.emptyTitle, texto: this.emptyDescription },
      sinFilas: this.sinFilas,
    });
  }

  private pedirCasoPropio(): DataGridCasoVacio | null {
    return (
      this.casoVacioPropio?.({
        busqueda: this.textoBusqueda,
        filtrosPuestos: this.etiquetas.length,
        filterValues: this.filterValues,
      }) ?? null
    );
  }

  /**
   * Con error o sin ninguna fila todavía, buscar y filtrar no sirven de nada. Si otra pestaña de
   * la pantalla puede traer filas, se conserva todo: es la salida.
   */
  get sinNada(): boolean {
    if (this.loading) return false;
    if (this.mensajeError) return true;
    const otraPestana = this.pestanasProyectadas?.opciones().some((vista) => vista.count !== 0);
    return !!this.vacioInicial && this.sinFilas && !otraPestana && !this.pedirCasoPropio();
  }

  get columnasOrdenables(): DataGridColumn<T>[] {
    if (this.serverSide && !this.resumenServidor) return [];
    return this.visibleColumns.filter((column) => this.isSortable(column));
  }

  get opcionesDeOrden(): OpcionOrden[] {
    return opcionesOrden(this.columnasOrdenables, this.rows[0], {
      columnId: this.sortColumnId,
      direction: this.sortDirection,
    });
  }

  ordenarPor({ columnId, direction }: OpcionOrden): void {
    this.sortColumnId = columnId;
    this.sortDirection = direction;
    this.currentPage = 1;
    this.pageInput = '1';
    this.persistPreferences();
    if (this.resumenServidor) this.emitServerQueryChange();
    this.volverArriba();
  }

  buscar(texto: string, espera = 300): void {
    const filtro = this.filtroBusqueda;
    if (!filtro) return;
    this.draftFilterValues = { ...this.draftFilterValues, [filtro.id]: texto };
    this.programarFiltros(espera);
  }

  abrirPanel(id: string | null): void {
    this.closePanels();
    this.panelAbierto = { id };
  }

  /** El orden de las claves recuerda en qué orden se pusieron los filtros. */
  ponerFiltros(cambios: { id: string; valor: DataGridFilterValue }[]): void {
    const valores = { ...this.draftFilterValues };
    for (const { id, valor } of cambios) {
      if (!filtroPuesto(valores[id])) delete valores[id];
      valores[id] = valor;
    }
    this.draftFilterValues = valores;
    this.applyFilters();
    this.volverArriba();
  }

  quitarFiltro(id: string): void {
    this.ponerFiltros([{ id, valor: this.emptyFilterValue(this.filters.find((f) => f.id === id)) }]);
  }

  /** Conserva la búsqueda y la pestaña. */
  quitarFiltrosDelPanel(): void {
    this.ponerFiltros(this.filtrosPanel.map((f) => ({ id: f.id, valor: this.emptyFilterValue(f) })));
  }

  /** Quita el filtro de una etiqueta y deja el foco en la vecina. */
  quitarEtiqueta(id: string): void {
    const indice = this.etiquetas.findIndex((etiqueta) => etiqueta.id === id);
    this.quitarFiltro(id);
    const vecina = this.etiquetas[Math.max(0, indice - 1)];
    this.enfocarLuego(vecina && `[data-quita="${CSS.escape(vecina.id)}"]`);
  }

  quitarTodasLasEtiquetas(): void {
    this.quitarFiltrosDelPanel();
    this.enfocarLuego();
  }

  resolverVacio(id: string): void {
    switch (id) {
      case ACCION_GRILLA.reintentar:
        this.panelAbierto = null;
        this.retry.emit();
        break;
      case ACCION_GRILLA.borrarBusqueda:
        this.buscar('', 0);
        this.campoBusqueda?.enfocar();
        break;
      case ACCION_GRILLA.quitarFiltro: {
        const filtro = filtroAQuitar(this.vuelven ?? {});
        if (filtro) this.quitarFiltro(filtro.id);
        this.enfocarLuego();
        break;
      }
      case ACCION_GRILLA.quitarFiltros:
        this.quitarTodasLasEtiquetas();
        break;
      default:
        this.accionVacio.emit(id);
    }
  }

  /** Sin destino, o si ya no está, el foco queda en el botón «Filtros» que se vea. */
  private enfocarLuego(selector = ''): void {
    afterNextRender(
      () => {
        const candidatos = this.host.querySelectorAll<HTMLElement>(
          selector ? `${selector}, [data-abre-filtros]` : '[data-abre-filtros]',
        );
        const visibles = [...candidatos].filter((el) => el.offsetParent !== null);
        const pedido = visibles.find((el) => !!selector && el.matches(selector));
        (pedido ?? visibles[0])?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  private volverArriba(): void {
    for (const el of this.host.querySelectorAll('.data-grid-scroll, app-card')) el.scrollTop = 0;
  }

  /** Avisa solo si cambió alguna fila o su orden: así no hay vueltas con la pantalla. */
  private avisarFilasVisibles(): void {
    const filas = this.recordarVisibles(
      [
        this.rows,
        this.rows.length,
        this.filters,
        this.filterValues,
        this.columns,
        [...this.visibleColumnIds].join(),
        this.sortColumnId,
        this.sortDirection,
        this.serverSide,
        this.panelFiltros,
      ],
      () => [...this.sortedRows],
    );
    const antes = this.ultimasVisibles;
    if (filas === antes) return;
    this.ultimasVisibles = filas;
    if (antes?.length === filas.length && filas.every((fila, i) => fila === antes[i])) return;
    queueMicrotask(() => this.filasVisiblesChange.emit(filas));
  }
}
