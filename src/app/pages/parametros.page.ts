import { ChangeDetectionStrategy, Component, viewChild } from '@angular/core';

import { ParametrosWorkspaceContainer } from '../features/parametros-generales/containers/parametros-workspace-container/parametros-workspace-container';

@Component({
  selector: 'app-parametros-page',
  standalone: true,
  imports: [ParametrosWorkspaceContainer],
  template: '<app-parametros-workspace-container />',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ParametrosPage {
  private readonly workspace = viewChild(ParametrosWorkspaceContainer);

  /** Guard de salida: delega en la pantalla, que sabe si hay cambios sin guardar. */
  puedeSalir(): boolean | Promise<boolean> {
    return this.workspace()?.puedeSalir() ?? true;
  }
}
