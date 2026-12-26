import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  DataGridCellDirective,
  DataGridComponent,
  EstadoFilaComponent,
  type DataGridExportEvent,
} from '../../../../shared/components/ui/data-grid';
import { descargarCsv } from '../../../../shared/dominio/csv';
import type { FilaReporte, IdReporte } from '../../models/reportes.model';
import { COLUMNAS_REPORTE, filasCsv, filtrosReporte } from '../../utils/reportes-grid.config';

/** La grilla de un reporte abierto, con sus totales al pie. */
@Component({
  selector: 'app-tabla-reporte',
  imports: [DataGridCellDirective, DataGridComponent, EstadoFilaComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './tabla-reporte.component.css',
  templateUrl: './tabla-reporte.component.html',
})
export class TablaReporteComponent {
  readonly reporte = input.required<IdReporte>();
  readonly titulo = input.required<string>();
  readonly filas = input.required<readonly FilaReporte[]>();
  /** Nombre del archivo exportado, sin extensión. */
  readonly archivo = input.required<string>();
  readonly departamento = input('');
  readonly conFicha = input(false);
  readonly cargando = input(false);
  readonly mensajeError = input('');
  readonly vacioTitulo = input('');
  readonly vacioDetalle = input('');
  readonly recargar = output<void>();
  readonly abrirDepartamento = output<string>();

  readonly columnas = computed(() => COLUMNAS_REPORTE[this.reporte()]);
  readonly filasGrilla = computed(() => [...this.filas()]);
  readonly filtros = computed(() =>
    filtrosReporte(this.reporte(), this.filas(), this.departamento()),
  );

  readonly porId = (_: number, fila: FilaReporte) => fila.id;

  exportar({ rows, columns }: DataGridExportEvent<FilaReporte>): void {
    descargarCsv(`${this.archivo()}.csv`, filasCsv(rows, columns));
  }
}
