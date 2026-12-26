import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { CalendarDays, Eye, LucideAngularModule, Pencil, Plus } from 'lucide-angular';

import {
  AccionesFilaComponent,
  DataGridCellDirective,
  DataGridComponent,
  EstadoFilaComponent,
  GridPestanasComponent,
  type DataGridBulkActionEvent,
  type DataGridBulkActionOption,
  type DataGridExportEvent,
  type EstadoTono,
  type GridPestana,
} from '../../../../shared/components/ui/data-grid';
import { descargarCsv } from '../../../../shared/dominio/csv';
import { formatearFecha } from '../../../../shared/dominio/fecha';
import {
  diasTexto,
  enDias,
  ESTADOS_SOLICITUD,
  SITUACIONES,
  type FilaSaldo,
  type FilaSolicitud,
} from '../../presenters/vacaciones-vista.presenter';
import {
  COLUMNAS_SALDOS,
  COLUMNAS_SOLICITUDES,
  filtrosSaldos,
  filtrosSolicitudes,
} from './columnas-vacaciones';

export type PestanaVacaciones = 'saldos' | 'solicitudes';

/** Las dos vistas del módulo: saldos por persona y solicitudes. */
@Component({
  selector: 'app-tabla-vacaciones',
  imports: [
    AccionesFilaComponent,
    DataGridCellDirective,
    DataGridComponent,
    EstadoFilaComponent,
    GridPestanasComponent,
    LucideAngularModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './tabla-vacaciones.component.css',
  templateUrl: './tabla-vacaciones.component.html',
})
export class TablaVacacionesComponent {
  readonly saldos = input.required<readonly FilaSaldo[]>();
  readonly solicitudes = input.required<readonly FilaSolicitud[]>();
  readonly pestana = input.required<PestanaVacaciones>();
  readonly cargando = input(false);
  readonly mensajeError = input('');
  readonly puedeEditar = input(false);
  readonly pestanaCambia = output<PestanaVacaciones>();
  readonly recargar = output<void>();
  /** Ids de contrato; vacío: se elige en el panel. */
  readonly registrar = output<number[]>();
  readonly verPersona = output<number>();
  readonly verSolicitud = output<number>();
  readonly feriados = output<void>();

  readonly calendario = CalendarDays;
  readonly ojo = Eye;
  readonly lapiz = Pencil;
  readonly mas = Plus;
  readonly tamanos = [10, 20, 30, 50];
  readonly columnasSaldos = COLUMNAS_SALDOS;
  readonly columnasSolicitudes = COLUMNAS_SOLICITUDES;

  readonly filtrosSaldos = computed(() => filtrosSaldos(this.saldos()));
  readonly filtrosSolicitudes = computed(() => filtrosSolicitudes(this.solicitudes()));
  readonly filasSaldos = computed(() => [...this.saldos()]);
  readonly filasSolicitudes = computed(() => [...this.solicitudes()]);
  readonly pestanas = computed((): GridPestana<PestanaVacaciones>[] => [
    { id: 'saldos', label: 'Saldos', count: this.saldos().length },
    { id: 'solicitudes', label: 'Solicitudes', count: this.solicitudes().length },
  ]);

  readonly porId = (_: number, fila: { id: number }) => fila.id;
  readonly accionesSeleccion = (): DataGridBulkActionOption[] => [
    {
      id: 'vacaciones',
      label: 'Dar vacaciones a los seleccionados',
      tone: 'info',
      skipConfirm: true,
    },
  ];

  darVacaciones({ rows }: DataGridBulkActionEvent<FilaSaldo>): void {
    if (rows.length) this.registrar.emit(rows.map((fila) => fila.id));
  }

  tonoSituacion(fila: FilaSaldo): EstadoTono {
    return SITUACIONES[fila.situacion].tono;
  }

  tonoEstado(fila: FilaSolicitud): EstadoTono {
    return ESTADOS_SOLICITUD[fila.estado].tono;
  }

  dias(valor: number): string {
    return diasTexto(valor);
  }

  enDias(valor: number): string {
    return enDias(valor);
  }

  periodo(fila: FilaSolicitud): string {
    return `${formatearFecha(fila.desde).slice(0, 5)} al ${formatearFecha(fila.hasta)}`;
  }

  porResponder(fila: FilaSolicitud): boolean {
    return this.puedeEditar() && fila.estado === 'sol';
  }

  exportar<T extends FilaSaldo | FilaSolicitud>({ rows, columns }: DataGridExportEvent<T>): void {
    const columnas = columns.filter((columna) => columna.field);
    descargarCsv(`vacaciones-${this.pestana()}.csv`, [
      columnas.map((columna) => columna.header),
      ...rows.map((fila, indice) =>
        columnas.map((columna) => {
          const valor = columna.field ? fila[columna.field] : '';
          return String(columna.format ? columna.format(valor, fila, indice) : (valor ?? ''));
        }),
      ),
    ]);
  }
}
