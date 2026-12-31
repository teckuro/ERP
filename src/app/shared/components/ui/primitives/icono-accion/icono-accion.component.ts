import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';

import { iconoDeAccion } from './icono-accion.rules';

/** Ícono de un botón o enlace de acción. Sale del mismo texto, así una acción se ve igual en todas partes. */
@Component({
  selector: 'app-icono-accion',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (icono(); as img) {
      <lucide-icon [img]="img" [size]="16" aria-hidden="true" />
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
      width: 16px;
      height: 16px;
      margin-right: 7px;
      vertical-align: -3px;
      line-height: 0;
    }

    :host(.sin-icono) {
      display: none;
    }
  `,
  host: { '[class.sin-icono]': '!icono()' },
})
export class IconoAccionComponent {
  readonly de = input.required<string | null | undefined>();
  readonly icono = computed(() => iconoDeAccion(this.de()));
}
