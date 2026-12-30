import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { LucideAngularModule, X } from 'lucide-angular';

import { avisosCerrados, cerrarAvisos } from './avisos-cerrados.util';

/**
 * Aviso de una línea sobre un listado, que se quita con la X.
 * Sin `claves` vuelve la próxima vez que la pantalla lo muestre. Con `claves` (una por cada cosa
 * pendiente) sigue cerrado durante la sesión, hasta que aparezca algo que no estaba al cerrarlo.
 */
@Component({
  selector: 'app-franja-aviso',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[hidden]': 'oculta()' },
  template: `
    @if (!oculta()) {
      <div class="contenido" [attr.role]="rol()"><ng-content /></div>
      <button type="button" aria-label="Cerrar aviso" title="Cerrar aviso" (click)="cerrar()">
        <lucide-icon [img]="iconoCerrar" [size]="16" aria-hidden="true" />
      </button>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex: 0 0 auto;
      align-items: flex-start;
      gap: 12px;
      border-bottom: 1px solid var(--erp-linea);
      background: #ffffff;
      padding: 4px 20px 4px 28px;
      color: var(--erp-aviso-texto);
      font-size: var(--erp-letra-13);
      line-height: 20px;
    }

    :host([hidden]) {
      display: none;
    }

    .contenido {
      flex: 1 1 auto;
      min-width: 0;
      padding-block: 6px;
    }

    button {
      display: inline-flex;
      flex: 0 0 auto;
      align-items: center;
      justify-content: center;
      width: 32px;
      height: 32px;
      border: 0;
      background: transparent;
      padding: 0;
      color: var(--erp-tinta-2);
      cursor: pointer;
    }

    button:hover {
      color: var(--erp-tinta);
    }

    @media (max-width: 767px) {
      :host {
        gap: 4px;
        padding: 0 4px 0 16px;
      }

      .contenido {
        padding-block: 12px;
      }

      button {
        width: 44px;
        height: 44px;
      }
    }
  `,
})
export class FranjaAvisoComponent {
  readonly claves = input<readonly string[]>([]);
  readonly rol = input<'status' | 'alert'>('status');

  readonly iconoCerrar = X;
  private readonly cerradaAhora = signal(false);
  private readonly cerradas = linkedSignal({
    source: this.claves,
    computation: () => avisosCerrados(),
  });
  readonly oculta = computed(() => {
    const claves = this.claves();
    if (!claves.length) return this.cerradaAhora();
    return claves.every((clave) => this.cerradas().has(clave));
  });

  cerrar(): void {
    if (!this.claves().length) {
      this.cerradaAhora.set(true);
      return;
    }
    this.cerradas.set(cerrarAvisos(this.claves()));
  }
}
