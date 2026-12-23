import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Los campos obligatorios no llevan marca visible: se escribe «(opcional)» en los que no lo son.
 * Quien usa lector de pantalla sí escucha que el campo es obligatorio.
 */
@Component({
  selector: 'app-empleado-field-required',
  standalone: true,
  template: `<span class="obligatorio">(obligatorio)</span>`,
  styles: [
    `
      :host {
        position: absolute;
      }

      .obligatorio {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmpleadoFieldRequiredComponent {}
