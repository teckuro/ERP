import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { Eye, Pencil, UserMinus, UserPlus } from 'lucide-angular/src/icons';

import type { EmpleadoListado } from '../../models/empleado-listado.model';
import {
  AccionesFilaComponent,
  DataGridBulkActionEvent,
  DataGridBulkActionResult,
  DataGridCellDirective,
  DataGridColumn,
  DataGridComponent,
  DataGridExportEvent,
  EstadoFilaComponent,
  GridPestana,
  GridPestanasComponent,
  type EstadoTono,
} from '../../../../shared/components/ui/data-grid';
import {
  crearAccionesMasivasEstadoEmpleado,
  crearColumnasGridTablaEmpleados,
  crearFiltrosGridTablaEmpleados,
  detalleAptitudListado,
  etiquetaAptitudListado,
  etiquetaEstadoListado,
  fichaPideAccion,
  tonoEstadoListado,
  trabajoEnTexto,
  type VistaListadoEmpleados,
} from '../../utils/tabla-empleados-listado.presenter';
import { altaPendiente } from '../../rules/empleado-cambio-estado-masivo.rules';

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
export class TablaEmpleadosComponent implements OnInit {
  @Input() empleados: EmpleadoListado[] = [];
  @Input() maxItems = 10;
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

  readonly eyeIcon = Eye;
  readonly continuarIcon = Pencil;
  readonly desactivarIcon = UserMinus;
  readonly reactivarIcon = UserPlus;

  readonly pageSizeOptions = [10, 20, 30, 50];

  readonly bulkStateActions = crearAccionesMasivasEstadoEmpleado();
  readonly columns = crearColumnasGridTablaEmpleados();
  filters: ReturnType<typeof crearFiltrosGridTablaEmpleados> = crearFiltrosGridTablaEmpleados();

  ngOnInit(): void {
    this.filters = crearFiltrosGridTablaEmpleados({
      filtroInicial: this.filtroSituacionFicha,
    });
  }

  cambiarVista(vista: string): void {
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

  exportEmpleados(event: DataGridExportEvent<EmpleadoListado>): void {
    const exportColumns = this.conRut(event.columns.filter((column) => Boolean(column.field)));
    const headers = exportColumns.map((column) => column.header);
    const rows = event.rows.map((empleado, index) =>
      exportColumns.map((column) => {
        const value = column.field ? empleado[column.field] : '';
        return String(column.format ? column.format(value, empleado, index) : (value ?? ''));
      }),
    );
    const csv = [headers, ...rows]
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
  trabajoEnTexto = trabajoEnTexto;

  /** El RUT va bajo el nombre y no tiene columna propia a la vista, pero el archivo lo necesita. */
  private conRut(columnas: DataGridColumn<EmpleadoListado>[]): DataGridColumn<EmpleadoListado>[] {
    if (columnas.some((columna) => columna.id === 'rut')) {
      return columnas;
    }
    const rut = this.columns.find((columna) => columna.id === 'rut');
    return rut ? [rut, ...columnas] : columnas;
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
