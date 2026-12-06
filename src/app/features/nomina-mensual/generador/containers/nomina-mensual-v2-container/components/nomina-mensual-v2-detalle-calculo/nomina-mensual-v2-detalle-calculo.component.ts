/** Desglose del cálculo de un trabajador, para el panel lateral del paso Cálculo. */

import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import {
  bloquesDesgloseCalculo,
  type FilaCalculoTrabajador,
} from '../../../../presenters/paso-calculo-fila.presenter';
import { EstadoVacioComponent } from '../../../../../../../shared/components/ui/feedback/estado-vacio/estado-vacio.component';

@Component({
  selector: 'app-nomina-detalle-calculo',
  standalone: true,
  imports: [EstadoVacioComponent],
  templateUrl: './nomina-mensual-v2-detalle-calculo.component.html',
  styleUrl: './nomina-mensual-v2-detalle-calculo.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NominaMensualV2DetalleCalculoComponent {
  readonly fila = input.required<FilaCalculoTrabajador>();
  readonly bloques = computed(() => bloquesDesgloseCalculo(this.fila()));
}
