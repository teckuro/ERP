import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Check, Download, Eye, LucideAngularModule } from 'lucide-angular';

import {
  AccionesFilaComponent,
  DataGridCellDirective,
  DataGridComponent,
  EstadoFilaComponent,
  GridPestanasComponent,
  type DataGridBulkActionEvent,
  type DataGridBulkActionOption,
  type DataGridExportEvent,
  type GridPestana,
} from '../../../../shared/components/ui/data-grid';
import { descargarCsv } from '../../../../shared/dominio/csv';
import { formatearClp } from '../../../../shared/dominio/moneda';
import {
  plural,
  totalDe,
  type FilaArchivo,
  type FilaPago,
} from '../../presenters/pagos-vista.presenter';
import {
  COLUMNAS_ARCHIVOS,
  COLUMNAS_PAGOS,
  FILTROS_ARCHIVOS,
  filtrosPagos,
} from './columnas-pagos';

export type PestanaPagos = 'por-pagar' | 'archivos';

@Component({
  selector: 'app-tabla-pagos',
  imports: [
    AccionesFilaComponent,
    DataGridCellDirective,
    DataGridComponent,
    EstadoFilaComponent,
    GridPestanasComponent,
    LucideAngularModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './tabla-pagos.component.css',
  templateUrl: './tabla-pagos.component.html',
})
export class TablaPagosComponent {
  readonly pagos = input.required<FilaPago[]>();
  readonly archivos = input.required<FilaArchivo[]>();
  readonly pestana = input.required<PestanaPagos>();
  readonly cargando = input(false);
  readonly mensajeError = input('');
  readonly puedeEditar = input(false);
  readonly pestanaCambia = output<PestanaPagos>();
  readonly recargar = output<void>();
  readonly verPago = output<string>();
  readonly verArchivo = output<number>();
  readonly crear = output<string[]>();
  readonly resultado = output<number>();
  readonly descargar = output<number>();

  readonly ojo = Eye;
  readonly check = Check;
  readonly bajar = Download;
  readonly sustantivo = { uno: 'pago', varios: 'pagos', ninguno: 'Ningún pago' };
  readonly tamanos = [10, 20, 30, 50];
  readonly columnas = COLUMNAS_PAGOS;
  readonly columnasArchivos = COLUMNAS_ARCHIVOS;
  readonly filtrosArchivos = FILTROS_ARCHIVOS;
  readonly filtros = computed(() => filtrosPagos(this.pagos()));
  readonly pestanas = computed((): GridPestana<PestanaPagos>[] => [
    { id: 'por-pagar', label: 'Por pagar', count: this.pagos().length },
    { id: 'archivos', label: 'Archivos', count: this.archivos().length },
  ]);

  readonly porPago = (_: number, fila: FilaPago) => fila.id;
  readonly porArchivo = (_: number, fila: FilaArchivo) => fila.id;
  readonly clp = formatearClp;
  readonly resumenSeleccion = (filas: FilaPago[]) =>
    `${plural(filas.length, 'seleccionado', 'seleccionados')}, ${formatearClp(totalDe(filas))}`;
  readonly accionesSeleccion = (): DataGridBulkActionOption[] => [
    { id: 'crear', label: 'Crear archivo de pago', tone: 'info', skipConfirm: true },
  ];

  aplicarSeleccion({ rows }: DataGridBulkActionEvent<FilaPago>): void {
    this.crear.emit(rows.map((fila) => fila.id));
  }

  exportarPagos(evento: DataGridExportEvent<FilaPago>): void {
    this.exportar('pagos-pendientes.csv', evento);
  }

  exportarArchivos(evento: DataGridExportEvent<FilaArchivo>): void {
    this.exportar('archivos-de-pago.csv', evento);
  }

  private exportar<T>(nombre: string, { rows, columns }: DataGridExportEvent<T>): void {
    const columnas = columns.filter((columna) => columna.field);
    descargarCsv(nombre, [
      columnas.map((columna) => columna.header),
      ...rows.map((fila, indice) =>
        columnas.map((columna) => {
          const valor = columna.field ? fila[columna.field] : '';
          // En el archivo los montos van como número.
          if (columna.id === 'monto' || columna.id === 'total') return String(valor);
          return String(columna.format ? columna.format(valor, fila, indice) : (valor ?? ''));
        }),
      ),
    ]);
  }

  /** Sin selección van todos: el panel dice cuántos quedan fuera y por qué. */
  crearConTodos(): void {
    this.crear.emit(this.pagos().map(({ id }) => id));
  }
}
