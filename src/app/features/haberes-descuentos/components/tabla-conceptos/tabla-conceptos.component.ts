import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Check, Eye, LucideAngularModule, Pencil } from 'lucide-angular';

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
import type {
  ConceptoVista,
  EstadoConcepto,
  GrupoConcepto,
} from '../../models/concepto-vista.model';
import { COLUMNAS_CONCEPTOS, FILTROS_CONCEPTOS, MARCAS_CONCEPTO } from './columnas-conceptos';

const TONOS: Readonly<Record<EstadoConcepto, EstadoTono>> = {
  falta: 'pendiente',
  activo: 'listo',
  inactivo: 'neutro',
};
const PESTANAS: readonly { id: GrupoConcepto; label: string }[] = [
  { id: 'haber', label: 'Haberes' },
  { id: 'descuento', label: 'Descuentos' },
  { id: 'aporte', label: 'Aportes de la empresa' },
];

@Component({
  selector: 'app-tabla-conceptos',
  imports: [
    AccionesFilaComponent,
    DataGridCellDirective,
    DataGridComponent,
    EstadoFilaComponent,
    GridPestanasComponent,
    LucideAngularModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './tabla-conceptos.component.css',
  templateUrl: './tabla-conceptos.component.html',
})
export class TablaConceptosComponent {
  readonly conceptos = input.required<readonly ConceptoVista[]>();
  readonly grupo = input.required<GrupoConcepto>();
  readonly cargando = input(false);
  readonly mensajeError = input('');
  readonly puedeEditar = input(false);
  readonly grupoCambia = output<GrupoConcepto>();
  readonly recargar = output<void>();
  readonly crear = output<void>();
  readonly abrir = output<number>();

  readonly visto = Check;
  readonly ojo = Eye;
  readonly lapiz = Pencil;
  readonly marcas = MARCAS_CONCEPTO;
  readonly filtros = FILTROS_CONCEPTOS;
  readonly tamanos = [10, 25, 50, 100];

  readonly columnas = computed(() => COLUMNAS_CONCEPTOS[this.grupo()]);
  readonly visibles = computed(() =>
    this.conceptos()
      .filter((concepto) => concepto.grupo === this.grupo())
      .sort((a, b) => a.ordenEstado - b.ordenEstado),
  );
  readonly pestanas = computed((): GridPestana<GrupoConcepto>[] =>
    PESTANAS.map((pestana) => ({
      ...pestana,
      count: this.conceptos().filter((concepto) => concepto.grupo === pestana.id).length,
    })),
  );

  readonly porId = (_: number, concepto: ConceptoVista) => concepto.id;

  tono(concepto: ConceptoVista): EstadoTono {
    return TONOS[concepto.estado];
  }

  editable(concepto: ConceptoVista): boolean {
    return this.puedeEditar() && !concepto.concepto.esSistema;
  }

  exportar({ rows, columns }: DataGridExportEvent<ConceptoVista>): void {
    const columnas = columns.filter((columna) => columna.field);
    descargarCsv(`conceptos-${this.grupo()}.csv`, [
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
