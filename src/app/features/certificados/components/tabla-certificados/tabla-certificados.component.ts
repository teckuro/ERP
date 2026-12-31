import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Eye, LucideAngularModule } from 'lucide-angular';

import {
  AccionesFilaComponent,
  DataGridCellDirective,
  DataGridComponent,
  GridPestanasComponent,
  type DataGridColumn,
  type DataGridExportEvent,
  type DataGridFilter,
  type GridPestana,
} from '../../../../shared/components/ui/data-grid';
import { contieneBusqueda, textoBusqueda } from '../../../../shared/dominio/busqueda';
import { descargarCsv } from '../../../../shared/dominio/csv';
import { formatearFecha } from '../../../../shared/dominio/fecha';
import { TIPOS_CERTIFICADO } from '../../models/certificado.model';
import type { FilaCertificado } from '../../presenters/certificados-vista.presenter';

export type PestanaReportes = 'reportes' | 'certificados';

const COLUMNAS: DataGridColumn<FilaCertificado>[] = [
  {
    id: 'numero',
    header: 'Número',
    field: 'numero',
    type: 'number',
    width: '110px',
    format: (_, fila) => fila.numeroTexto,
    priorityResponsive: 'tertiary',
  },
  {
    id: 'nombre',
    header: 'Trabajador',
    field: 'nombre',
    minWidth: '210px',
    hideable: false,
    priorityResponsive: 'primary',
  },
  {
    id: 'tipo',
    header: 'Certificado',
    field: 'tipoTexto',
    minWidth: '210px',
    sinTituloEnMovil: true,
    priorityResponsive: 'secondary',
  },
  {
    id: 'destino',
    header: 'Para',
    field: 'destino',
    minWidth: '170px',
    format: (valor) => String(valor ?? '—'),
    priorityResponsive: 'tertiary',
  },
  {
    id: 'emitido',
    header: 'Emitido',
    field: 'emitidoEl',
    width: '120px',
    format: (valor) => formatearFecha(String(valor)),
    priorityResponsive: 'secondary',
  },
  {
    id: 'acciones',
    header: 'Acciones',
    width: '96px',
    align: 'center',
    sortable: false,
    hideable: false,
    priorityResponsive: 'secondary',
  },
];

const FILTROS: DataGridFilter<FilaCertificado>[] = [
  {
    id: 'busqueda',
    label: 'Buscar trabajador',
    field: 'nombre',
    type: 'text',
    placeholder: 'Nombre o RUT',
    predicate: (fila, valor) =>
      contieneBusqueda({ busqueda: textoBusqueda([fila.nombre], fila.rut) }, valor),
  },
  {
    id: 'tipo',
    label: 'Certificado',
    field: 'tipoTexto',
    type: 'select',
    emptyLabel: 'Todos',
    options: Object.values(TIPOS_CERTIFICADO),
  },
];

@Component({
  selector: 'app-tabla-certificados',
  imports: [
    AccionesFilaComponent,
    DataGridCellDirective,
    DataGridComponent,
    GridPestanasComponent,
    LucideAngularModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: '../../../reportes/components/tabla-reporte/tabla-reporte.component.css',
  template: `
    <app-data-grid
      title="Certificados emitidos"
      [primaryActionLabel]="puedeEmitir() ? 'Emitir certificado' : ''"
      [primaryActionDisabled]="cargando()"
      (primaryAction)="emitir.emit()"
      [columns]="columnas"
      [rows]="filas()"
      [filters]="filtros"
      [filtersEnabled]="true"
      [filtrosPrincipales]="2"
      [deferFiltersWhenRowsEmpty]="true"
      gridHeight="100%"
      [maxItems]="10"
      [pageSizeOptions]="tamanos"
      [loading]="cargando()"
      loadingLabel="Cargando los certificados…"
      [mensajeError]="mensajeError()"
      [trackBy]="porId"
      persistenceKey="certificados.v1"
      className="reportes-grid"
      cardClassName="erp-fullscreen-grid-card"
      [showExportAction]="true"
      (export)="exportar($event)"
      (refresh)="recargar.emit()"
      (retry)="recargar.emit()"
      emptyTitle="Aún no hay certificados"
      [emptyDescription]="
        puedeEmitir()
          ? 'Emita el primero con el botón de arriba.'
          : 'Aquí aparecen los que se emitan.'
      "
      emptyTitleWhenFiltered="Ningún certificado coincide con los filtros"
      emptyDescriptionWhenFiltered="Cambie la búsqueda o limpie los filtros."
    >
      <app-grid-pestanas
        erpGridPestanas
        aria-label="Vistas de reportes"
        [opciones]="pestanas()"
        activa="certificados"
        (elegir)="pestanaCambia.emit($any($event))"
      />
      <ng-template appDataGridCell="nombre" let-fila>
        <button type="button" class="nombre" title="Ver certificado" (click)="ver.emit(fila.id)">
          {{ fila.nombre }}
        </button>
      </ng-template>
      <ng-template appDataGridCell="acciones" let-fila>
        <app-acciones-fila>
          <button
            type="button"
            title="Ver certificado"
            [attr.aria-label]="'Ver el certificado ' + fila.numeroTexto"
            data-testid="ver-certificado"
            (click)="ver.emit(fila.id)"
          >
            <lucide-icon [img]="ojo" />
          </button>
        </app-acciones-fila>
      </ng-template>
    </app-data-grid>
  `,
})
export class TablaCertificadosComponent {
  readonly filas = input.required<FilaCertificado[]>();
  /** `null`: se abrió sin la otra pestaña, desde la ficha del trabajador. */
  readonly totalReportes = input<number | null>(null);
  readonly cargando = input(false);
  readonly mensajeError = input('');
  readonly puedeEmitir = input(false);
  readonly pestanaCambia = output<PestanaReportes>();
  readonly recargar = output<void>();
  readonly emitir = output<void>();
  readonly ver = output<number>();

  readonly ojo = Eye;
  readonly columnas = COLUMNAS;
  readonly filtros = FILTROS;
  readonly tamanos = [10, 20, 30, 50];
  readonly pestanas = computed((): GridPestana<PestanaReportes>[] => {
    const totalReportes = this.totalReportes();
    return [
      ...(totalReportes === null
        ? []
        : [{ id: 'reportes' as const, label: 'Reportes', count: totalReportes }]),
      {
        id: 'certificados',
        label: 'Certificados',
        ...(this.cargando() || this.mensajeError() ? {} : { count: this.filas().length }),
      },
    ];
  });

  readonly porId = (_: number, fila: FilaCertificado) => fila.id;

  exportar({ rows, columns }: DataGridExportEvent<FilaCertificado>): void {
    const columnas = columns.filter((columna) => columna.field);
    descargarCsv('certificados.csv', [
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
