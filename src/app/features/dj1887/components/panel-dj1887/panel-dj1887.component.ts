import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { PanelLateralComponent } from '../../../../shared/components/ui/feedback/panel-lateral/panel-lateral.component';
import type { AvisoDj } from '../../models/dj1887.model';
import type { BloqueDj } from '../../presenters/dj1887-vista.presenter';
import { IconoAccionComponent } from '../../../../shared/components/ui/primitives/icono-accion/icono-accion.component';

/** Detalle de una persona o de la declaración entera. Los botones propios van como contenido. */
@Component({
  selector: 'app-panel-dj1887',
  imports: [IconoAccionComponent, PanelLateralComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './panel-dj1887.component.html',
  styleUrls: [
    '../../../../shared/components/ui/feedback/panel-lateral/panel-piezas.css',
    './panel-dj1887.component.css',
  ],
})
export class PanelDj1887Component {
  readonly titulo = input.required<string>();
  readonly subtitulo = input('');
  readonly avisos = input<readonly AvisoDj[]>([]);
  readonly bloques = input.required<readonly BloqueDj[]>();

  readonly cerrar = output<void>();

  readonly tituloAvisos = computed(() =>
    this.avisos().some((aviso) => aviso.nivel === 'corregir')
      ? 'Falta corregir'
      : 'Revise antes de presentar',
  );
}
