import {
  Component,
  EventEmitter,
  Input,
  OnChanges,
  OnInit,
  Output,
  SimpleChanges,
  ViewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import {
  Check,
  ChevronRight,
  CircleAlert,
  Eye,
  Pencil,
  UserMinus,
  UserPlus,
} from 'lucide-angular/src/icons';

import type { EmpleadoListado } from '../../models/empleado-listado.model';
import {
  PAGINA_VACIA,
  type PaginaEmpleados,
  type VistaListadoEmpleados,
} from '../../models/empleado-listado-pagina.model';
import {
  AccionesFilaComponent,
  DataGridBulkActionEvent,
  DataGridBulkActionResult,
  DataGridCellDirective,
  DataGridComponent,
  DataGridContextoVacio,
  DataGridExportEvent,
  DataGridServerQuery,
  EstadoFilaComponent,
  GridPestana,
  GridPestanasComponent,
  type EstadoTono,
} from '../../../../shared/components/ui/data-grid';
import {
  ACCION_AGREGAR,
  casoSinEmpleados,
  vacioSinEmpleados,
  vistaDeAccion,
} from '../../utils/empleados-sin-datos.presenter';
import {
  cargoEnTexto,
  crearAccionesMasivasEstadoEmpleado,
  crearColumnasGridTablaEmpleados,
  crearFiltrosGridTablaEmpleados,
  departamentoEnTexto,
  detalleAptitudListado,
  etiquetaAptitudListado,
  etiquetaEstadoListado,
  fichaPideAccion,
  filasArchivoEmpleados,
  formatearSueldoListado,
  ingresoEnTexto,
  pendienteListado,
  resumenParaGrilla,
  tonoEstadoListado,
} from '../../utils/tabla-empleados-listado.presenter';
import { altaPendiente } from '../../rules/empleado-cambio-estado-masivo.rules';

/** `v3`: cambiaron las columnas y los filtros; lo guardado antes ya no calza. */
export const CLAVE_PREFERENCIAS = 'empleados.data-grid.v3';

@Component({
  selector: 'app-tabla-empleados',
  standalone: true,
  imports: [
    AccionesFilaComponent,
    DataGridCellDirective,
    DataGridComponent,
    EstadoFilaComponent,
    GridPestanasComponent,
    LucideAngularModule,
    RouterLink,
  ],
  templateUrl: './tabla-empleados.html',
  styleUrl: './tabla-empleados.css',
})
export class TablaEmpleadosComponent implements OnInit, OnChanges {
  /** La página a la vista y las cantidades de todo el resultado. */
  @Input() pagina: PaginaEmpleados = PAGINA_VACIA;
  /** Se está pidiendo otra página; la actual sigue a la vista. */
  @Input() actualizando = false;
  /** Lee todas las filas del resultado, para descargarlas. `null` si no se pudo. */
  @Input() leerTodas: () => Promise<EmpleadoListado[] | null> = async () => this.pagina.filas;
  /** Persona con la ficha abierta, para marcar su fila. */
  @Input() idAbierto: number | null = null;
  @Input() maxItems = 50;
  @Input() loading = false;
  @Input() mensajeError = '';
  @Input() bulkActionLoading = false;
  @Input() bulkActionResult: DataGridBulkActionResult<EmpleadoListado> | null = null;
  @Input() navegandoCreacion = false;
  /** Precarga filtro de situación (puente Resumen `?filtro=`). */
  @Input() filtroSituacionFicha: 'incompletas' | 'aptas' | null = null;
  /** false = perfil de solo consulta: oculta crear, acciones masivas y desactivar. */
  @Input() puedeEditar = true;
  /** Pestañas del listado con su cantidad; las filas ya vienen filtradas por la pestaña activa. */
  @Input() vistas: readonly GridPestana<VistaListadoEmpleados>[] = [];
  @Input() vista: VistaListadoEmpleados = 'activos';
  @Output() readonly vistaChange = new EventEmitter<VistaListadoEmpleados>();
  @Output() readonly refresh = new EventEmitter<void>();
  @Output() readonly bulkAction = new EventEmitter<DataGridBulkActionEvent<EmpleadoListado>>();
  @Output() readonly createEmpleado = new EventEmitter<void>();
  /** Pide desactivar un empleado desde su fila (el contenedor confirma y guarda). */
  @Output() readonly desactivarEmpleado = new EventEmitter<EmpleadoListado>();
  /** Pide reactivar un empleado inactivo desde su fila (REQ-052). */
  @Output() readonly reactivarEmpleado = new EventEmitter<EmpleadoListado>();

  /** Página, orden o filtros que pide la grilla. También la primera vez, con lo que recordaba. */
  @Output() readonly consultaChange = new EventEmitter<DataGridServerQuery>();

  @ViewChild(DataGridComponent) private readonly grilla?: DataGridComponent<EmpleadoListado>;

  readonly alDiaIcon = Check;
  readonly faltaIcon = CircleAlert;
  readonly flechaIcon = ChevronRight;
  readonly eyeIcon = Eye;
  readonly continuarIcon = Pencil;
  readonly desactivarIcon = UserMinus;
  readonly reactivarIcon = UserPlus;

  readonly pageSizeOptions = [10, 20, 30, 50];

  readonly bulkStateActions = crearAccionesMasivasEstadoEmpleado();
  readonly columns = crearColumnasGridTablaEmpleados();
  readonly clavePreferencias = CLAVE_PREFERENCIAS;
  readonly ordenInicial = { columnId: 'nombre', direction: 'asc' } as const;
  readonly sustantivo = { uno: 'persona', varios: 'personas', ninguno: 'Nadie' };
  filters = crearFiltrosGridTablaEmpleados();
  vacioInicial = vacioSinEmpleados(true);
  resumen = resumenParaGrilla(PAGINA_VACIA, 'activos', false);

  ngOnInit(): void {
    // Quien llega con un filtro desde otra pantalla debe ver eso, no lo que filtró la última vez.
    if (this.filtroSituacionFicha) {
      olvidarFiltrosGuardados();
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['pagina'] || changes['filtroSituacionFicha']) {
      this.filters = crearFiltrosGridTablaEmpleados({
        filtroInicial: this.filtroSituacionFicha,
        pendientes: this.pagina.pendientes,
        opciones: this.pagina.opciones,
      });
    }
    if (changes['pagina'] || changes['actualizando']) {
      this.resumen = resumenParaGrilla(this.pagina, this.vista, this.actualizando);
    }
    if (changes['puedeEditar']) {
      this.vacioInicial = vacioSinEmpleados(this.puedeEditar);
    }
  }

  /** Lo que la grilla no sabe cuando no queda nadie: a quién hay en las otras pestañas. */
  readonly casoVacio = (contexto: DataGridContextoVacio) =>
    casoSinEmpleados(
      {
        pagina: this.pagina,
        vista: this.vista,
        opcionesPendientes: this.opcionesPendientes(),
      },
      contexto,
    );

  resolverVacio(accion: string): void {
    if (accion === ACCION_AGREGAR) {
      this.onCrearEmpleado();
      return;
    }
    const vista = vistaDeAccion(accion);
    if (vista) {
      this.cambiarVista(vista);
    }
  }

  /** Otra pestaña es otro resultado: se empieza por su primera página. */
  cambiarVista(vista: string): void {
    this.grilla?.clearSelection();
    this.grilla?.firstPage();
    this.vistaChange.emit(vista as VistaListadoEmpleados);
  }

  trackByEmpleadoId(_index: number, empleado: EmpleadoListado): number {
    return empleado.id;
  }

  onCrearEmpleado(): void {
    if (this.navegandoCreacion) {
      return;
    }
    this.createEmpleado.emit();
  }

  async exportEmpleados(event: DataGridExportEvent<EmpleadoListado>): Promise<void> {
    const filas = event.scope === 'filtered' ? await this.leerTodas() : event.rows;
    if (!filas) return;
    const columnas = event.columns.map(({ id }) => id);
    const csv = filasArchivoEmpleados(filas, columnas)
      .map((row) => row.map((value) => `"${value.replace(/"/g, '""')}"`).join(';'))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');

    anchor.href = url;
    anchor.download = this.exportFileName(event);
    anchor.click();
    URL.revokeObjectURL(url);
  }

  /** «Desactivar» no se ofrece a quien ya está inactivo ni a quien tiene el alta sin terminar. */
  puedeDesactivar(empleado: EmpleadoListado): boolean {
    return this.puedeEditar && empleado.estado !== 'inactivo' && !altaPendiente(empleado);
  }

  /** «Reactivar» solo para Inactivos (REQ-052). */
  puedeReactivar(empleado: EmpleadoListado): boolean {
    return this.puedeEditar && empleado.estado === 'inactivo' && !altaPendiente(empleado);
  }

  primaryActionLink(empleado: EmpleadoListado): (string | number)[] {
    if (empleado.pasoAltaAvanzada !== null) {
      return ['/empleados', 'nuevo'];
    }
    return ['/empleados', empleado.id];
  }

  primaryActionQueryParams(empleado: EmpleadoListado): Record<string, string> {
    if (empleado.pasoAltaAvanzada !== null) {
      return { idPersona: String(empleado.id) };
    }
    return {};
  }

  /** «Continuar alta» si quedó un borrador; si no, «Ver ficha». */
  menuPrimaryActionLabel(empleado: EmpleadoListado): string {
    return empleado.pasoAltaAvanzada !== null ? 'Continuar alta' : 'Ver ficha';
  }

  pendingLabel = etiquetaAptitudListado;
  pendingTitle = detalleAptitudListado;
  fichaPideAccion = fichaPideAccion;
  labelEstadoVisual = etiquetaEstadoListado;
  tonoEstado: (empleado: EmpleadoListado) => EstadoTono = tonoEstadoListado;
  pendiente = pendienteListado;
  cargo = cargoEnTexto;
  departamento = departamentoEnTexto;
  ingreso = ingresoEnTexto;
  sueldo = formatearSueldoListado;

  alDia(empleado: EmpleadoListado): boolean {
    return etiquetaAptitudListado(empleado) === 'Al día';
  }

  private opcionesPendientes(): { value: string; label: string }[] {
    const opciones = this.filters.find(({ id }) => id === 'situacionFicha')?.options ?? [];
    return opciones.flatMap((opcion) => (typeof opcion === 'string' ? [] : [opcion]));
  }

  private exportFileName(event: DataGridExportEvent<EmpleadoListado>): string {
    const suffixByScope: Record<DataGridExportEvent<EmpleadoListado>['scope'], string> = {
      page: 'pagina_actual',
      selected: 'seleccionados',
      filtered: 'filtrados',
    };
    const columnSuffix = event.includeHiddenColumns ? 'todas_columnas' : 'columnas_visibles';

    return `empleados_${suffixByScope[event.scope]}_${columnSuffix}.csv`;
  }
}

function olvidarFiltrosGuardados(): void {
  const guardado = localStorage.getItem(CLAVE_PREFERENCIAS);
  if (!guardado) return;
  try {
    const { filterValues: _filtros, ...resto } = JSON.parse(guardado) as Record<string, unknown>;
    localStorage.setItem(CLAVE_PREFERENCIAS, JSON.stringify(resto));
  } catch {
    localStorage.removeItem(CLAVE_PREFERENCIAS);
  }
}
