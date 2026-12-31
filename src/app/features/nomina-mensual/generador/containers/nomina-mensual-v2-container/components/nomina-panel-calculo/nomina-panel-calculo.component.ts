import { ChangeDetectionStrategy, Component, computed, input, model, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { PuedeEscribirDirective } from '../../../../../../../core/auth/puede-escribir.directive';
import { AvisoInfoComponent } from '../../../../../../../shared/components/ui/feedback/aviso-info/aviso-info.component';
import {
  LiquidacionDocumentoSheetComponent,
  type LiquidacionDocumentoSheetPresentacionVm,
} from '../../../../../../../shared/components/documento-liquidacion-sheet';
import {
  GridPestanasComponent,
  type GridPestana,
} from '../../../../../../../shared/components/ui/data-grid';
import { PanelLateralComponent } from '../../../../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { enlaceCompletarFicha } from '../../../../../../empleados/rules/enlace-completar-ficha.rules';
import type { VistaComparacion } from '../../../../presenters/nomina-comparacion.presenter';
import { hayAlgoQueRevisar } from '../../../../presenters/nomina-observaciones-calculo.presenter';
import type { FilaCalculoTrabajador } from '../../../../presenters/paso-calculo-fila.presenter';
import { NominaComparacionMesComponent } from '../nomina-comparacion-mes/nomina-comparacion-mes.component';
import { NominaMensualV2DetalleCalculoComponent } from '../nomina-mensual-v2-detalle-calculo/nomina-mensual-v2-detalle-calculo.component';
import { IconoAccionComponent } from '../../../../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

export type PestanaPanelCalculo = 'desglose' | 'cambio' | 'liquidacion';

/** El cálculo de una persona: desglose, por qué cambió y cómo queda su liquidación. */
@Component({
  selector: 'app-nomina-panel-calculo',
  imports: [
    IconoAccionComponent,
    AvisoInfoComponent,
    RouterLink,
    PuedeEscribirDirective,
    LiquidacionDocumentoSheetComponent,
    GridPestanasComponent,
    PanelLateralComponent,
    NominaComparacionMesComponent,
    NominaMensualV2DetalleCalculoComponent,
  ],
  templateUrl: './nomina-panel-calculo.component.html',
  styleUrl: '../../../../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NominaPanelCalculoComponent {
  readonly fila = input.required<FilaCalculoTrabajador>();
  readonly nominaId = input.required<string>();
  /** Mes con que se compara, en minúsculas. `null`: no hay con qué comparar. */
  readonly mesAnterior = input<string | null>(null);
  /** `null`: la persona no estaba en la nómina del mes anterior. */
  readonly comparacion = input<VistaComparacion | null>(null);
  readonly documento = input<LiquidacionDocumentoSheetPresentacionVm | null>(null);
  readonly cargando = input(false);
  readonly pestana = model.required<PestanaPanelCalculo>();

  readonly cerrar = output<void>();
  readonly verParaImprimir = output<void>();

  readonly subtitulo = computed(() => {
    const { rut, tipoContrato } = this.fila();
    return [rut, tipoContrato].filter(Boolean).join(', ');
  });

  readonly pestanas = computed<GridPestana[]>(() => [
    { id: 'desglose', label: 'Desglose' },
    ...(this.mesAnterior() ? [{ id: 'cambio', label: '¿Por qué cambió?' }] : []),
    { id: 'liquidacion', label: 'Liquidación' },
  ]);

  readonly porRevisar = computed(() => hayAlgoQueRevisar(this.fila().origen?.issues ?? []));

  readonly enlaceFicha = computed(() =>
    enlaceCompletarFicha(
      this.fila().idPersona,
      { tipo: 'nomina', nominaId: this.nominaId() },
      null,
    ),
  );
}
