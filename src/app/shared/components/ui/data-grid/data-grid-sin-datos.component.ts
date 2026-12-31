import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import {
  CircleCheckIcon,
  LucideAngularModule,
  SearchIcon,
  Settings2Icon,
  UnplugIcon,
  UsersIcon,
} from 'lucide-angular';

import type { DataGridCasoVacio } from './data-grid.types';
import { IconoAccionComponent } from '../primitives/icono-accion/icono-accion.component';

const ICONOS = {
  vacio: UsersIcon,
  busqueda: SearchIcon,
  filtros: Settings2Icon,
  error: UnplugIcon,
  listo: CircleCheckIcon,
};

/** Recuadro centrado que dice por qué no hay filas y qué hacer. */
@Component({
  selector: 'app-grid-sin-datos',
  imports: [IconoAccionComponent, LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="recuadro" [attr.data-tono]="caso().tono" role="status">
      <span class="icono"><lucide-icon [img]="icono()" aria-hidden="true" /></span>
      <h2>{{ caso().titulo }}</h2>
      <p>
        @for (parte of partes(); track $index) {
          <span [class.fuerte]="parte.fuerte">{{ parte.texto }}</span>
        }
      </p>
      @if (caso().accion; as boton) {
        <button type="button" class="principal" (click)="elegir.emit(boton.id)">
          <app-icono-accion [de]="boton.label" />
          {{ boton.label }}
        </button>
      }
      @if (caso().enlace; as enlace) {
        <button type="button" class="enlace" (click)="elegir.emit(enlace.id)">
          <app-icono-accion [de]="enlace.label" />
          {{ enlace.label }}
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      display: grid;
      flex: 1 0 auto;
      place-items: center;
      box-sizing: border-box;
      width: 100%;
      min-height: 100%;
      padding: 20px var(--data-grid-gutter, 28px);
      background: var(--erp-fondo-suave);
      font-size: var(--erp-letra-14);
      line-height: calc(20 / 14);
    }

    .recuadro {
      box-sizing: border-box;
      width: 100%;
      max-width: 468px;
      padding: 30px 36px 32px;
      border: 1px solid var(--erp-linea-fuerte);
      border-radius: 8px;
      background: #ffffff;
      text-align: center;
      animation: recuadro-entra 220ms cubic-bezier(0.2, 0.8, 0.2, 1);
    }

    @keyframes recuadro-entra {
      from {
        opacity: 0;
        transform: translateY(6px);
      }
    }

    .icono {
      display: grid;
      place-items: center;
      margin: 0 auto 12px;
      color: var(--erp-tinta-3);
    }

    .icono lucide-icon {
      width: 28px;
      height: 28px;
    }

    [data-tono='bien'] .icono {
      color: var(--erp-listo-texto);
    }

    [data-tono='aviso'] .icono {
      color: var(--erp-aviso-texto);
    }

    h2 {
      margin: 0 0 6px;
      color: var(--erp-tinta);
      font-size: var(--erp-letra-16);
      font-weight: 600;
      line-height: 1.25;
      overflow-wrap: anywhere;
      text-wrap: balance;
    }

    p {
      margin: 0;
      color: var(--erp-tinta-3);
      overflow-wrap: anywhere;
      text-wrap: pretty;
    }

    .fuerte {
      color: var(--erp-tinta);
      font-weight: 600;
    }

    button {
      display: block;
      max-width: 100%;
      margin: 20px auto 0;
      overflow: hidden;
      font-size: var(--erp-letra-16);
      font-weight: 600;
      text-overflow: ellipsis;
      white-space: nowrap;
      cursor: pointer;
    }

    button:focus-visible {
      outline: 2px solid var(--erp-primary);
      outline-offset: 2px;
    }

    .principal {
      height: 40px;
      padding: 0 20px;
      border: 0;
      border-radius: 6px;
      background: var(--erp-primary);
      color: #ffffff;
    }

    .principal:hover {
      background: var(--erp-primary-hover);
    }

    .enlace {
      min-height: 32px;
      margin-top: 8px;
      padding: 0 8px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--erp-primary);
    }

    .enlace:hover {
      text-decoration: underline;
      text-underline-offset: 3px;
    }

    @media (max-width: 767px) {
      :host {
        padding: 16px;
      }

      .recuadro {
        padding: 26px 22px 28px;
      }

      .principal {
        height: 46px;
      }

      .enlace {
        min-height: 44px;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .recuadro {
        animation: none;
      }
    }
  `,
})
export class DataGridSinDatosComponent {
  readonly caso = input.required<DataGridCasoVacio>();
  /** Id de la acción o del enlace. */
  readonly elegir = output<string>();

  readonly icono = computed(() => ICONOS[this.caso().icono ?? 'vacio']);
  readonly partes = computed(() => {
    const texto = this.caso().texto;
    return (typeof texto === 'string' ? [texto] : texto).map((parte) =>
      typeof parte === 'string'
        ? { texto: parte, fuerte: false }
        : { texto: parte.fuerte, fuerte: true },
    );
  });
}
