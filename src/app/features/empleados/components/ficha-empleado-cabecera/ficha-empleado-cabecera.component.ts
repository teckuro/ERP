import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';
import { Check } from 'lucide-angular/src/icons';

import type { CabeceraFicha } from '../../utils/ficha-empleado-panel.presenter';

/** Quién es, cuánto gana y con qué contrato. Al editar, sueldo y contrato están en el formulario. */
@Component({
  selector: 'app-ficha-empleado-cabecera',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="estado" [class.estado--con-vecinos]="posicion()" data-testid="ficha-estado">
      @if (posicion()) {
        <span class="estado__posicion" role="status" data-testid="ficha-posicion">
          {{ posicion()
          }}<span class="solo-lector">: {{ cabecera().nombres }} {{ cabecera().apellidos }}</span>
        </span>
      }
      @if (cabecera().estado; as estado) {
        <span [class]="'estado__texto estado__texto--' + estado.tono">
          @if (estado.tono === 'listo') {
            <lucide-icon [img]="listoIcon" [size]="17" aria-hidden="true" />
          }
          {{ estado.texto }}
        </span>
      }
    </p>
    <!-- El título del panel ya lo dice a los lectores de pantalla. -->
    <p class="nombre" aria-hidden="true">
      @if (cabecera().apellidos) {
        <b>{{ cabecera().apellidos }}</b>, {{ cabecera().nombres }}
      } @else {
        <b>{{ cabecera().nombres }}</b>
      }
    </p>
    <p class="puesto">
      <span>{{ cabecera().cargo }}</span>
      <span class="puesto__rut">{{ cabecera().rut }}</span>
    </p>
    @if (!editando()) {
      <dl data-testid="ficha-resumen">
        <div>
          <dt>{{ cabecera().etiquetaSueldo }}</dt>
          <dd class="sueldo">{{ cabecera().sueldo }}</dd>
        </div>
        <div>
          <dt>{{ cabecera().ingreso }}</dt>
          <dd class="contrato">
            <span class="solo-lector">Contrato: </span>{{ cabecera().contrato }}
          </dd>
        </div>
      </dl>
    }
  `,
  styles: `
    :host {
      display: block;
      padding: 8px 24px 14px;
      color: var(--ficha-tinta);
      font-variant-numeric: tabular-nums;
    }

    p,
    dl,
    dd {
      margin: 0;
    }

    /* A la derecha queda la X del panel. */
    .estado {
      display: flex;
      min-height: 40px;
      align-items: center;
      padding-right: 40px;
      font-size: var(--erp-letra-13);
      line-height: 18px;
    }

    .estado--con-vecinos {
      gap: 14px;
      padding-right: 132px;
    }

    .estado__posicion {
      color: var(--ficha-gris);
      white-space: nowrap;
    }

    .estado__texto {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-weight: 500;
    }

    .estado__texto--listo {
      color: var(--ficha-listo);
    }

    .estado__texto--curso::before {
      width: 8px;
      height: 8px;
      border-radius: 999px;
      background: var(--ficha-ambar);
      content: '';
    }

    .nombre {
      font-size: var(--erp-letra-24);
      letter-spacing: -0.01em;
      line-height: 28px;
      overflow-wrap: anywhere;
      text-wrap: balance;
    }

    .nombre b {
      font-weight: 600;
    }

    .puesto {
      display: flex;
      flex-wrap: wrap;
      gap: 0 14px;
      margin-top: 3px;
      font-size: var(--erp-letra-14);
      line-height: 20px;
      overflow-wrap: anywhere;
    }

    .puesto__rut {
      color: var(--ficha-gris);
      white-space: nowrap;
    }

    dl {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 10px 36px;
      margin-top: 14px;
    }

    /* El valor va arriba y su etiqueta abajo, sin alterar el orden de lectura. */
    dl > div {
      display: flex;
      flex-direction: column-reverse;
    }

    dt {
      margin-top: 4px;
      color: var(--ficha-gris);
      font-size: var(--erp-letra-13);
      line-height: 18px;
    }

    .sueldo {
      font-size: var(--erp-letra-24);
      font-weight: 650;
      letter-spacing: -0.02em;
      line-height: 1;
    }

    .contrato {
      font-size: var(--erp-letra-16);
      font-weight: 600;
      line-height: 20px;
    }

    .solo-lector {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }

    @media (max-width: 767px) {
      :host {
        padding: 2px 16px 14px;
      }

      .estado {
        min-height: 44px;
        padding-right: 48px;
      }

      dl {
        gap: 10px 32px;
        margin-top: 12px;
      }
    }
  `,
})
export class FichaEmpleadoCabeceraComponent {
  readonly cabecera = input.required<CabeceraFicha>();
  readonly editando = input(false);
  /** «3 de 49» en el listado desde el que se abrió. */
  readonly posicion = input('');

  readonly listoIcon = Check;
}
