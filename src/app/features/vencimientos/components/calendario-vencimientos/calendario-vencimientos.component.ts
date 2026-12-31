import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import {
  COLUMNAS_ATRASO,
  presentarCalendario,
} from '../../presenters/calendario-vencimientos.presenter';
import type { FilaVencimiento } from '../../presenters/vencimientos-vista.presenter';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** Lo que viene, por fecha, y lo atrasado en un cuadro de meses. */
@Component({
  selector: 'app-calendario-vencimientos',
  imports: [IconoAccionComponent, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './calendario-vencimientos.component.html',
  styleUrl: './calendario-vencimientos.component.css',
})
export class CalendarioVencimientosComponent {
  readonly filas = input.required<readonly FilaVencimiento[]>();
  readonly hoy = input.required<string>();
  readonly fallos = input<readonly string[]>([]);
  readonly resolver = output<FilaVencimiento>();
  readonly verPendientes = output<void>();

  readonly columnas = COLUMNAS_ATRASO;
  readonly vista = computed(() => presentarCalendario(this.filas(), this.hoy(), this.fallos()));
}
