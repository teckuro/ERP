import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ArrowRight, LucideAngularModule } from 'lucide-angular';

import {
  AccionesFilaComponent,
  DataGridCellDirective,
  DataGridComponent,
  GridPestanasComponent,
  type GridPestana,
} from '../../../../shared/components/ui/data-grid';
import type { PestanaReportes } from '../../../certificados/components/tabla-certificados/tabla-certificados.component';
import type { IdReporte, ReporteCatalogo } from '../../models/reportes.model';
import { COLUMNAS_CATALOGO } from '../../utils/reportes-grid.config';

/** Lista de reportes disponibles para el perfil. */
@Component({
  selector: 'app-tabla-catalogo',
  imports: [
    AccionesFilaComponent,
    DataGridCellDirective,
    DataGridComponent,
    GridPestanasComponent,
    LucideAngularModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: '../tabla-reporte/tabla-reporte.component.css',
  template: `
    <app-data-grid
      title="Reportes"
      [columns]="columnas"
      [rows]="filas()"
      gridHeight="100%"
      [maxItems]="10"
      [loading]="cargando()"
      loadingLabel="Cargando los reportes…"
      [mensajeError]="mensajeError()"
      [trackBy]="porId"
      className="reportes-grid"
      cardClassName="erp-fullscreen-grid-card"
      (retry)="recargar.emit()"
      emptyTitle="No tiene reportes disponibles"
      emptyDescription="Pida acceso a quien administra los perfiles."
    >
      @if (pestanas().length) {
        <app-grid-pestanas
          erpGridPestanas
          aria-label="Vistas de reportes"
          [opciones]="pestanas()"
          activa="reportes"
          (elegir)="pestanaCambia.emit($any($event))"
        />
      }
      <ng-template appDataGridCell="nombre" let-fila>
        <button type="button" class="nombre" title="Abrir reporte" (click)="abrir.emit(fila.id)">
          {{ fila.nombre }}
        </button>
      </ng-template>
      <ng-template appDataGridCell="acciones" let-fila>
        <app-acciones-fila>
          <button
            type="button"
            title="Abrir reporte"
            [attr.aria-label]="'Abrir reporte ' + fila.nombre"
            data-testid="abrir-reporte"
            (click)="abrir.emit(fila.id)"
          >
            <lucide-icon [img]="ir" />
          </button>
        </app-acciones-fila>
      </ng-template>
    </app-data-grid>
  `,
})
export class TablaCatalogoComponent {
  readonly reportes = input.required<readonly ReporteCatalogo[]>();
  readonly cargando = input(false);
  readonly mensajeError = input('');
  readonly pestanas = input<GridPestana<PestanaReportes>[]>([]);
  readonly pestanaCambia = output<PestanaReportes>();
  readonly abrir = output<IdReporte>();
  readonly recargar = output<void>();

  readonly ir = ArrowRight;
  readonly columnas = COLUMNAS_CATALOGO;
  readonly filas = computed(() => [...this.reportes()]);
  readonly porId = (_: number, fila: ReporteCatalogo) => fila.id;
}
