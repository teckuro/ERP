import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';

import { CambiosSinGuardarService } from '../core/cambios-sin-guardar/cambios-sin-guardar.service';
import { MessageBoxComponent } from '../shared/components/ui/feedback/message-box/message-box.component';

/** La única pregunta por cambios sin guardar, para todas las pantallas (F-13). */
@Component({
  selector: 'app-aviso-cambios-sin-guardar',
  imports: [MessageBoxComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:beforeunload)': 'alCerrarPestana($event)' },
  template: `
    @if (cambios.pregunta()) {
      <app-message-box
        variant="decision"
        mode="modal"
        width="sm"
        title="¿Descartar lo que escribió?"
        message="Los cambios que no haya guardado se perderán."
        primaryLabel="Descartar"
        secondaryLabel="Seguir editando"
        initialFocus="secondary"
        (action)="cambios.descartar()"
        (secondary)="cambios.seguirEditando()"
        (dismiss)="cambios.seguirEditando()"
      />
    }
  `,
})
export class AvisoCambiosSinGuardarComponent {
  protected readonly cambios = inject(CambiosSinGuardarService);

  constructor() {
    // Si se deja el marco con la pregunta abierta (sesión cerrada), no debe reaparecer al volver.
    inject(DestroyRef).onDestroy(() => this.cambios.seguirEditando());
  }

  /** Al cerrar o recargar la pestaña el texto lo pone el navegador. */
  alCerrarPestana(evento: BeforeUnloadEvent): void {
    if (this.cambios.hayCambios()) evento.preventDefault();
  }
}
