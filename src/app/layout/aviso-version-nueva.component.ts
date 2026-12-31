import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { CambiosSinGuardarService } from '../core/cambios-sin-guardar/cambios-sin-guardar.service';
import { VersionNuevaService } from '../core/version-nueva/version-nueva.service';
import { MessageBoxComponent } from '../shared/components/ui/feedback/message-box/message-box.component';

/** Aviso cuando una pantalla no abre. Va en la raíz para cubrir también el ingreso. */
@Component({
  selector: 'app-aviso-version-nueva',
  imports: [MessageBoxComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (texto(); as t) {
      <app-message-box
        variant="decision"
        mode="modal"
        width="sm"
        [title]="t.titulo"
        [message]="t.mensaje"
        primaryLabel="Recargar"
        secondaryLabel="Seguir aquí"
        [initialFocus]="t.conCambios ? 'secondary' : 'primary'"
        (action)="versionNueva.recargar()"
        (secondary)="versionNueva.cerrar()"
      />
    }
  `,
})
export class AvisoVersionNuevaComponent {
  protected readonly versionNueva = inject(VersionNuevaService);
  private readonly cambios = inject(CambiosSinGuardarService);

  protected readonly texto = computed(() => {
    const motivo = this.versionNueva.aviso();
    if (!motivo) return null;
    const conCambios = this.cambios.hayCambios();
    const nueva = motivo === 'version-nueva';
    const siguiente = nueva
      ? 'Recargue la página para abrir la pantalla que eligió.'
      : 'Revise su conexión a internet y recargue la página.';
    return {
      conCambios,
      titulo: nueva ? 'Hay una versión nueva del ERP' : 'No se pudo abrir la pantalla',
      mensaje: conCambios
        ? 'Lo que escribió sigue en la pantalla. Guárdelo antes de recargar.'
        : siguiente,
    };
  });
}
