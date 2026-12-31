/** Desglose del cálculo de un trabajador, para el panel lateral del paso Cálculo. */

import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { AvisoInfoComponent } from '../../../../../../../shared/components/ui/feedback/aviso-info/aviso-info.component';
import { ubicarObservacionesCalculo } from '../../../../presenters/nomina-observaciones-calculo.presenter';
import {
  bloquesDesgloseCalculo,
  type FilaCalculoTrabajador,
} from '../../../../presenters/paso-calculo-fila.presenter';

@Component({
  selector: 'app-nomina-detalle-calculo',
  imports: [AvisoInfoComponent],
  templateUrl: './nomina-mensual-v2-detalle-calculo.component.html',
  styleUrl: './nomina-mensual-v2-detalle-calculo.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NominaMensualV2DetalleCalculoComponent {
  readonly fila = input.required<FilaCalculoTrabajador>();
  readonly bloques = computed(() => bloquesDesgloseCalculo(this.fila()));
  readonly observaciones = computed(() =>
    ubicarObservacionesCalculo(this.fila().origen?.issues ?? [], this.bloques()),
  );
}
