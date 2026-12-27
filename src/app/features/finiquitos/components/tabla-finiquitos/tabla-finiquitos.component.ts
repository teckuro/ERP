import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Eye, LucideAngularModule, Pencil } from 'lucide-angular';

import {
  AccionesFilaComponent,
  DataGridCellDirective,
  DataGridComponent,
  EstadoFilaComponent,
  GridPestanasComponent,
  type DataGridExportEvent,
  type GridPestana,
} from '../../../../shared/components/ui/data-grid';
import { descargarCsv } from '../../../../shared/dominio/csv';
import { formatearClp } from '../../../../shared/dominio/moneda';
import { enProceso, type FilaFiniquito } from '../../presenters/finiquitos-vista.presenter';
import { COLUMNAS_FINIQUITOS, filtrosFiniquitos } from './columnas-finiquitos';

export type PestanaFiniquitos = 'todos' | 'proceso' | 'pagados';

const EN_PESTANA: Readonly<Record<PestanaFiniquitos, (fila: FilaFiniquito) => boolean>> = {
  todos: () => true,
  proceso: (fila) => enProceso(fila.estado),
  pagados: (fila) => fila.estado === 'pagado',
};

@Component({
  selector: 'app-tabla-finiquitos',
  imports: [
    AccionesFilaComponent,
    DataGridCellDirective,
    DataGridComponent,
    EstadoFilaComponent,
    GridPestanasComponent,
    LucideAngularModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './tabla-finiquitos.component.css',
  templateUrl: './tabla-finiquitos.component.html',
})
export class TablaFiniquitosComponent {
  readonly filas = input.required<readonly FilaFiniquito[]>();
  readonly pestana = input.required<PestanaFiniquitos>();
  readonly cargando = input(false);
  readonly mensajeError = input('');
  readonly puedeEditar = input(false);
  readonly pestanaCambia = output<PestanaFiniquitos>();
  readonly recargar = output<void>();
  readonly nuevo = output<void>();
  readonly ver = output<number>();

  readonly ojo = Eye;
  readonly lapiz = Pencil;
  readonly tamanos = [10, 20, 30, 50];
  readonly columnas = COLUMNAS_FINIQUITOS;
  readonly filtros = computed(() => filtrosFiniquitos(this.filas()));
  readonly visibles = computed(() => this.filas().filter(EN_PESTANA[this.pestana()]));
  readonly pestanas = computed((): GridPestana<PestanaFiniquitos>[] =>
    (
      [
        ['todos', 'Todos'],
        ['proceso', 'En proceso'],
        ['pagados', 'Pagados'],
      ] as const
    ).map(([id, label]) => ({ id, label, count: this.filas().filter(EN_PESTANA[id]).length })),
  );

  readonly porId = (_: number, fila: FilaFiniquito) => fila.id;
  readonly clp = formatearClp;

  porRevisar(fila: FilaFiniquito): boolean {
    return this.puedeEditar() && fila.estado === 'revision';
  }

  exportar({ rows, columns }: DataGridExportEvent<FilaFiniquito>): void {
    const columnas = columns.filter((columna) => columna.field);
    descargarCsv('finiquitos.csv', [
      columnas.map((columna) => columna.header),
      ...rows.map((fila, indice) =>
        columnas.map((columna) => {
          const valor = columna.field ? fila[columna.field] : '';
          // En el archivo los montos van como número.
          if (columna.id === 'total') return String(fila.total);
          return String(columna.format ? columna.format(valor, fila, indice) : (valor ?? ''));
        }),
      ),
    ]);
  }
}
