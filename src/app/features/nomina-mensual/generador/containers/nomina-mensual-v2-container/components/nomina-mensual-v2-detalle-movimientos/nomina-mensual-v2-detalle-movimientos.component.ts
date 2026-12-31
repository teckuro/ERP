/** Movimientos de un trabajador, para el panel lateral del paso Movimientos. */

import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { PuedeEscribirDirective } from '../../../../../../../core/auth/puede-escribir.directive';
import { formatearClp } from '../../../../../../../shared/dominio/moneda';
import type { ItemMovimientoTrabajador } from '../../../../../models/movimiento-nomina.models';
import {
  accionesDeItem,
  describirItem,
  etiquetaEstadoItem,
  type AccionItemMovimiento,
} from '../../../../presenters/nomina-movimientos-por-trabajador.presenter';
import { EstadoFilaComponent } from '../../../../../../../shared/components/ui/data-grid';
import { EstadoVacioComponent } from '../../../../../../../shared/components/ui/feedback/estado-vacio/estado-vacio.component';
import { IconoAccionComponent } from '../../../../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

export interface SolicitudItemMovimiento {
  accion: AccionItemMovimiento;
  item: ItemMovimientoTrabajador;
}

const TONO = {
  pendiente: 'pendiente',
  aplicado: 'listo',
  omitido: 'neutro',
  'por-autorizar': 'pendiente',
} as const;

@Component({
  selector: 'app-nomina-detalle-movimientos',
  standalone: true,
  imports: [
    IconoAccionComponent,
    EstadoFilaComponent,
    EstadoVacioComponent,
    PuedeEscribirDirective,
  ],
  templateUrl: './nomina-mensual-v2-detalle-movimientos.component.html',
  styleUrl: './nomina-mensual-v2-detalle-movimientos.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NominaMensualV2DetalleMovimientosComponent {
  readonly items = input.required<readonly ItemMovimientoTrabajador[]>();
  /** Claves `item:<id>` con una acción en curso. */
  readonly trabajos = input<ReadonlySet<string>>(new Set());
  readonly solicitud = output<SolicitudItemMovimiento>();

  readonly filas = computed(() =>
    this.items().map((item) => ({
      item,
      monto: item.monto == null ? '' : formatearClp(item.monto),
      descripcion: describirItem(item),
      estado: etiquetaEstadoItem(item.estado),
      tono: TONO[item.estado],
      acciones: accionesDeItem(item),
      ocupado: this.trabajos().has(`item:${item.itemId}`),
    })),
  );
}
