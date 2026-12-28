import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Eye, LucideAngularModule } from 'lucide-angular';

import {
  AccionesFilaComponent,
  DataGridCellDirective,
  DataGridComponent,
  EstadoFilaComponent,
  GridPestanasComponent,
  type EstadoTono,
  type GridPestana,
} from '../../../../shared/components/ui/data-grid';
import type { PestanaDeclaraciones } from '../../../declaraciones/models/declaracion-vista.model';
import type { EstadoFilaDj, FilaDj } from '../../presenters/dj1887-vista.presenter';
import { COLUMNAS_DJ, FILTROS_DJ } from '../../utils/dj1887-grid.config';

const TONOS: Readonly<Record<EstadoFilaDj, EstadoTono>> = {
  corregir: 'pendiente',
  revisar: 'curso',
  listo: 'listo',
};

/** Personas de la DJ 1887: qué se informa de cada una y a quién le falta corregir algo. */
@Component({
  selector: 'app-tabla-dj1887',
  imports: [
    AccionesFilaComponent,
    DataGridCellDirective,
    DataGridComponent,
    EstadoFilaComponent,
    GridPestanasComponent,
    LucideAngularModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './tabla-dj1887.component.html',
  styleUrl: './tabla-dj1887.component.css',
})
export class TablaDj1887Component {
  readonly filas = input.required<FilaDj[]>();
  readonly pestanas = input.required<GridPestana<PestanaDeclaraciones>[]>();
  readonly vacio = input.required<{ titulo: string; detalle: string }>();
  readonly cargando = input(false);
  readonly mensajeError = input('');

  readonly pestanaCambia = output<PestanaDeclaraciones>();
  readonly recargar = output<void>();
  readonly ver = output<string>();

  readonly ojo = Eye;
  readonly columnas = COLUMNAS_DJ;
  readonly filtros = FILTROS_DJ;
  readonly tamanos = [10, 20, 30, 50];
  readonly porId = (_: number, fila: FilaDj) => fila.id;

  tono(fila: FilaDj): EstadoTono {
    return TONOS[fila.estado];
  }
}
