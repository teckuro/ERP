import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
} from '@angular/core';

/** Vista de la grilla, con la cantidad de registros que trae. */
export interface GridPestana<Id extends string = string> {
  id: Id;
  label: string;
  count?: number;
  /** En vez de la cantidad, cómo va. Ej.: «enviado», «vence hoy». */
  nota?: string;
}

/**
 * Pestañas de vistas en la barra de la grilla. Se proyectan con `erpGridPestanas` cuando la
 * pantalla filtra las filas por su cuenta:
 * `<app-grid-pestanas erpGridPestanas [opciones]="vistas()" [activa]="vista()" (elegir)="…" />`.
 */
@Component({
  selector: 'app-grid-pestanas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (vista of opciones(); track vista.id) {
      <button
        type="button"
        class="pestana"
        [attr.aria-pressed]="activa() === vista.id"
        [attr.data-testid]="'vista-' + vista.id"
        [disabled]="deshabilitado()"
        (click)="elegir.emit(vista.id)"
      >
        {{ vista.label }}
        @if (vista.nota || vista.count !== undefined) {
          <span class="pestana__n">{{ vista.nota || vista.count }}</span>
        }
      </button>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: flex;
      min-width: 0;
      margin-left: -12px;
      overflow-x: auto;
      scrollbar-width: none;
    }

    .pestana {
      min-height: 36px;
      padding: 0 12px;
      border: 0;
      border-bottom: 2px solid transparent;
      background: transparent;
      color: var(--erp-tinta-3);
      font-size: var(--erp-letra-14);
      font-weight: 500;
      white-space: nowrap;
      cursor: pointer;
    }

    .pestana:hover:not(:disabled) {
      color: var(--erp-tinta);
    }

    .pestana[aria-pressed='true'] {
      border-bottom-color: var(--erp-primary);
      color: var(--erp-primary);
      font-weight: 600;
    }

    .pestana:focus-visible {
      outline: 2px solid var(--erp-primary);
      outline-offset: -2px;
    }

    .pestana__n {
      font-weight: 400;
    }

    @media (max-width: 1024px) {
      .pestana {
        min-height: 44px;
      }
    }
  `,
  host: { role: 'group' },
})
export class GridPestanasComponent {
  readonly opciones = input.required<readonly GridPestana[]>();
  readonly activa = input.required<string>();
  readonly deshabilitado = input(false);
  readonly elegir = output<string>();
  private readonly franja = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    // En móvil no caben todas: la elegida queda a la vista sin mover la página.
    afterRenderEffect(() => {
      this.activa();
      const elegida = this.franja.querySelector<HTMLElement>("[aria-pressed='true']");
      if (!elegida) return;
      const sobra = elegida.offsetLeft + elegida.offsetWidth - this.franja.clientWidth;
      this.franja.scrollLeft = Math.max(0, sobra);
    });
  }
}

/**
 * Tono de un estado: siempre un punto con texto, sin fondo. `pendiente` y `critico` llevan además
 * el texto en color, porque piden algo a la persona.
 */
export type EstadoTono = 'listo' | 'curso' | 'neutro' | 'pendiente' | 'critico';

/** Estado de una fila, con el mismo código de color en todas las grillas. */
@Component({
  selector: 'app-estado-fila',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ng-content />`,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      max-width: 100%;
      color: var(--erp-tinta);
      font-size: var(--erp-letra-13);
      font-weight: 400;
      line-height: calc(20 / 13);
      /* En la línea de base quedaba un píxel más abajo que el resto de la fila. */
      vertical-align: top;
    }

    :host::before {
      content: '';
      flex: none;
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--erp-neutro);
    }

    :host([data-tono='listo'])::before {
      background: var(--erp-listo);
    }

    :host([data-tono='curso'])::before {
      background: var(--erp-primary);
    }

    :host([data-tono='pendiente']),
    :host([data-tono='critico']) {
      font-weight: 500;
    }

    :host([data-tono='pendiente']) {
      color: var(--erp-aviso-texto);
    }

    :host([data-tono='pendiente'])::before {
      background: var(--erp-aviso);
    }

    :host([data-tono='critico']) {
      color: var(--erp-error-texto);
    }

    :host([data-tono='critico'])::before {
      background: var(--erp-error);
    }
  `,
  host: { '[attr.data-tono]': 'tono()' },
})
export class EstadoFilaComponent {
  readonly tono = input<EstadoTono>('neutro');
}

/**
 * Acciones de una fila: íconos sin texto, cada uno siempre en el mismo lugar. Cuando una acción
 * no aplica se deja `<span class="hueco"></span>` para que las demás no se corran.
 * `<app-acciones-fila><button type="button" title="Ver ficha"><lucide-icon …/></button></app-acciones-fila>`
 */
@Component({
  selector: 'app-acciones-fila',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ng-content />`,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 2px;
    }

    :host ::ng-deep > :is(button, a) {
      display: grid;
      flex: none;
      place-items: center;
      width: 32px;
      height: 32px;
      padding: 0;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--erp-tinta-2);
      cursor: pointer;
      transition: background-color 120ms ease;
    }

    :host ::ng-deep > .hueco {
      flex: none;
      width: 32px;
      height: 32px;
    }

    :host ::ng-deep > :is(button, a):hover {
      background: var(--erp-elegido);
      color: var(--erp-primary);
    }

    :host ::ng-deep > [data-peligro]:hover {
      background: var(--erp-error-fondo);
      color: var(--erp-error);
    }

    :host ::ng-deep > :is(button, a):focus-visible {
      outline: 2px solid var(--erp-primary);
      outline-offset: -2px;
    }

    :host ::ng-deep > button:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }

    :host ::ng-deep lucide-icon {
      width: 17px;
      height: 17px;
    }

    @media (max-width: 1024px) {
      :host ::ng-deep > :is(button, a, .hueco) {
        width: 44px;
        height: 44px;
      }
    }

    @media (max-width: 767px) {
      :host ::ng-deep > .hueco {
        display: none;
      }
    }
  `,
  host: { '(click)': '$event.stopPropagation()' },
})
export class AccionesFilaComponent {}
