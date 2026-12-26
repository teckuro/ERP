import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { CircleX, Eye, LucideAngularModule, Pencil } from 'lucide-angular';

import {
  AccionesFilaComponent,
  DataGridCellDirective,
  DataGridComponent,
  EstadoFilaComponent,
  type EstadoTono,
} from '../../../../shared/components/ui/data-grid';
import type { FilaGridHaberDescuento } from '../../models/haber-descuento-asignacion-listado.vm';
import {
  crearColumnasGridHaberDescuento,
  crearFiltrosGridHaberDescuento,
  esOperativa,
  etiquetaTipoConceptoHd,
  TONOS_VIGENCIA,
} from '../../utils/haber-descuento-asignacion-listado.presenter';

/** Haberes y descuentos que se repiten para una persona. */
@Component({
  selector: 'app-tabla-movimientos-fijos',
  imports: [
    AccionesFilaComponent,
    DataGridCellDirective,
    DataGridComponent,
    EstadoFilaComponent,
    LucideAngularModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './tabla-movimientos-fijos.component.css',
  templateUrl: './tabla-movimientos-fijos.component.html',
})
export class TablaMovimientosFijosComponent {
  readonly filas = input.required<FilaGridHaberDescuento[]>();
  readonly cargando = input(false);
  readonly mensajeError = input('');
  readonly puedeEditar = input(false);
  readonly recargar = output<void>();
  readonly registrar = output<void>();
  readonly abrir = output<FilaGridHaberDescuento>();
  readonly cerrarMovimiento = output<FilaGridHaberDescuento>();

  readonly lapiz = Pencil;
  readonly ojo = Eye;
  readonly termino = CircleX;
  readonly columnas = crearColumnasGridHaberDescuento();
  readonly filtros = crearFiltrosGridHaberDescuento();
  readonly etiquetaTipo = etiquetaTipoConceptoHd;
  readonly porId = (_: number, fila: FilaGridHaberDescuento) => fila.idAsignacion;

  tono(fila: FilaGridHaberDescuento): EstadoTono {
    return TONOS_VIGENCIA[fila.estadoVigencia];
  }

  editable(fila: FilaGridHaberDescuento): boolean {
    return this.puedeEditar() && esOperativa(fila);
  }
}
