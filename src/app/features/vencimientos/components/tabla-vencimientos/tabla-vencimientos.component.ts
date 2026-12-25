import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ArrowRight, LucideAngularModule } from 'lucide-angular';

import {
  AccionesFilaComponent,
  DataGridCellDirective,
  DataGridComponent,
  EstadoFilaComponent,
  GridPestanasComponent,
  type DataGridExportEvent,
  type EstadoTono,
  type GridPestana,
} from '../../../../shared/components/ui/data-grid';
import { descargarCsv } from '../../../../shared/dominio/csv';
import { formatearFecha } from '../../../../shared/dominio/fecha';
import {
  ESTADOS_VENCIMIENTO,
  filasDePestana,
  type FilaVencimiento,
  type PestanaVencimientos,
} from '../../presenters/vencimientos-vista.presenter';
import { COLUMNAS_VENCIMIENTOS, filtrosVencimientos } from './columnas-vencimientos';

@Component({
  selector: 'app-tabla-vencimientos',
  imports: [
    AccionesFilaComponent,
    DataGridCellDirective,
    DataGridComponent,
    EstadoFilaComponent,
    GridPestanasComponent,
    LucideAngularModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './tabla-vencimientos.component.html',
  styleUrl: './tabla-vencimientos.component.css',
})
export class TablaVencimientosComponent {
  readonly filas = input.required<readonly FilaVencimiento[]>();
  readonly pestana = input.required<PestanaVencimientos>();
  readonly cargando = input(false);
  readonly mensajeError = input('');
  /** Qué decir si no hay filas; depende de si todas las fuentes respondieron. */
  readonly textoVacio = input.required<{ titulo: string; detalle: string }>();
  readonly puedeCrear = input(false);
  readonly nuevo = output<void>();
  readonly pestanaCambia = output<PestanaVencimientos>();
  readonly recargar = output<void>();
  readonly resolver = output<FilaVencimiento>();

  readonly ir = ArrowRight;
  readonly columnas = COLUMNAS_VENCIMIENTOS;
  readonly tamanos = [10, 20, 30, 50];

  readonly visibles = computed(() => filasDePestana(this.filas(), this.pestana()));
  readonly filtros = computed(() => filtrosVencimientos(this.filas()));
  readonly pestanas = computed((): GridPestana<PestanaVencimientos>[] => {
    const contar = (id: PestanaVencimientos) => filasDePestana(this.filas(), id).length;
    return [
      { id: 'pendientes', label: 'Pendientes', count: contar('pendientes') },
      { id: 'proximos', label: 'Próximos 9 días', count: contar('proximos') },
      { id: 'listos', label: 'Listos', count: contar('listos') },
    ];
  });

  readonly porId = (_: number, fila: FilaVencimiento) => fila.id;

  tono(fila: FilaVencimiento): EstadoTono {
    return ESTADOS_VENCIMIENTO[fila.estado].tono;
  }

  fecha(valor: string): string {
    return formatearFecha(valor);
  }

  exportar({ rows }: DataGridExportEvent<FilaVencimiento>): void {
    descargarCsv('vencimientos.csv', [
      ['Fecha', 'Qué hay que hacer', 'Detalle', 'Tipo', 'Plazo', 'Estado'],
      ...rows.map((fila) => [
        formatearFecha(fila.fecha),
        fila.titulo,
        fila.detalle,
        fila.tipo,
        fila.plazo,
        fila.estadoTexto,
      ]),
    ]);
  }
}
