import { ChangeDetectionStrategy, Component, effect, input, output } from '@angular/core';

const DURACION_MS = 5000;

/**
 * Confirma en una línea algo que salió bien («Bono registrado para 3 personas») y se va solo.
 * Los errores no van aquí: necesitan quedarse a la vista (`app-message-box`).
 */
@Component({
  selector: 'app-aviso-breve',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.elevado]': 'elevado()' },
  template: `<div role="status">
    @if (texto()) {
      <p>{{ texto() }}</p>
    }
  </div>`,
  styles: `
    :host {
      position: fixed;
      z-index: 950;
      /* Sobre los botones que un panel o la grilla dejan al pie. */
      bottom: 84px;
      left: 50%;
      width: max-content;
      max-width: calc(100% - 32px);
      transform: translateX(-50%);
      pointer-events: none;
    }

    :host(.elevado) {
      bottom: 136px;
    }

    p {
      margin: 0;
      border-radius: 6px;
      background: var(--erp-tinta);
      padding: 10px 16px;
      color: #ffffff;
      font-size: var(--erp-letra-14);
      font-weight: 500;
      line-height: 20px;
    }
  `,
})
export class AvisoBreveComponent {
  readonly texto = input('');
  /** Con un panel cuyos botones ocupan dos filas. */
  readonly elevado = input(false);
  readonly cerrar = output<void>();

  constructor() {
    effect((alLimpiar) => {
      if (!this.texto()) return;
      const reloj = setTimeout(() => this.cerrar.emit(), DURACION_MS);
      alLimpiar(() => clearTimeout(reloj));
    });
  }
}
