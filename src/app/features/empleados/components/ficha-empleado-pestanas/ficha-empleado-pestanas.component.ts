import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import type { PestanaFicha } from '../../utils/ficha-empleado-panel.presenter';

export interface PestanaConPendientes {
  id: PestanaFicha;
  label: string;
  count?: number;
}

/**
 * Pestañas de la ficha. `app-grid-pestanas` se desliza cuando no caben; aquí se reparten para que
 * las cinco se vean siempre, y el número de pendientes va resaltado.
 */
@Component({
  selector: 'app-ficha-empleado-pestanas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'group', '[class.juntas]': 'juntas()' },
  template: `
    @for (item of opciones(); track item.id) {
      <button
        type="button"
        class="pestana"
        [class.pestana--larga]="item.id === 'pago-contacto'"
        [attr.aria-pressed]="activa() === item.id"
        [attr.data-testid]="'vista-' + item.id"
        [disabled]="deshabilitado()"
        (click)="elegir.emit(item.id)"
      >
        {{ item.label }}
        @if (item.count) {
          <span class="pestana__n">
            {{ item.count }}<span class="solo-lector"> por completar</span>
          </span>
        }
      </button>
    }
  `,
  styles: `
    :host {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      padding: 0 24px;
    }

    :host(.juntas) {
      justify-content: flex-start;
      gap: 28px;
    }

    .pestana {
      position: relative;
      min-height: 42px;
      border: 0;
      border-bottom: 3px solid transparent;
      background: transparent;
      padding: 3px 0 0;
      color: var(--ficha-gris);
      font: inherit;
      font-size: var(--erp-letra-14);
      font-weight: 500;
      line-height: 16px;
      white-space: nowrap;
      cursor: pointer;
    }

    .pestana:hover:not(:disabled) {
      color: var(--ficha-tinta);
    }

    .pestana[aria-pressed='true'] {
      border-bottom-color: var(--ficha-accion);
      color: var(--ficha-accion);
    }

    .pestana:focus-visible {
      outline: 2px solid var(--ficha-accion);
      outline-offset: -2px;
    }

    .pestana__n {
      display: inline-block;
      min-width: 17px;
      margin-left: 4px;
      border-radius: 999px;
      background: var(--ficha-numero-fondo);
      color: var(--ficha-numero);
      font-size: var(--erp-letra-12);
      font-weight: 700;
      line-height: 17px;
      text-align: center;
    }

    .solo-lector {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }

    @media (max-width: 900px) {
      .pestana {
        min-height: 50px;
      }
    }

    @media (max-width: 767px) {
      :host {
        padding: 0 16px;
      }
    }

    /* «Pago y contacto» baja a dos líneas y el número sube a la esquina. */
    @media (max-width: 479px) {
      :host,
      :host(.juntas) {
        justify-content: space-between;
        gap: 6px;
        padding: 0 16px;
      }

      .pestana {
        font-size: var(--erp-letra-13);
      }

      .pestana--larga {
        width: 56px;
        white-space: normal;
      }

      .pestana__n {
        position: absolute;
        top: 1px;
        right: -9px;
        min-width: 15px;
        margin: 0;
        font-size: var(--erp-letra-12);
        line-height: 15px;
      }
    }
  `,
})
export class FichaEmpleadoPestanasComponent {
  readonly opciones = input.required<readonly PestanaConPendientes[]>();
  readonly activa = input.required<PestanaFicha>();
  /** En el panel ancho van juntas a la izquierda. */
  readonly juntas = input(false);
  readonly deshabilitado = input(false);
  readonly elegir = output<PestanaFicha>();
}
