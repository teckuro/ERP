import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import { formatearClp } from '../../../../shared/dominio/moneda';
import type { FilaPago } from '../../presenters/pagos-vista.presenter';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** Un pago pendiente: a quién, dónde y qué le falta. */
@Component({
  selector: 'app-panel-pago-pendiente',
  imports: [IconoAccionComponent, PanelLateralComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
  templateUrl: './panel-pago.component.html',
})
export class PanelPagoPendienteComponent {
  readonly pago = input.required<FilaPago>();
  readonly enviable = input(false);
  readonly puedeVerFicha = input(false);
  readonly crear = output<void>();
  readonly cerrar = output<void>();

  readonly clp = formatearClp;
}
