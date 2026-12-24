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
      color: #5b6678;
      font-size: 0.934rem;
      font-weight: 500;
      white-space: nowrap;
      cursor: pointer;
    }

    .pestana:hover:not(:disabled) {
      color: #172033;
    }

    .pestana[aria-pressed='true'] {
      border-bottom-color: #1f4e8c;
      color: #1f4e8c;
      font-weight: 600;
    }

    .pestana:focus-visible {
      outline: 2px solid #1f4e8c;
      outline-offset: -2px;
    }

    .pestana__n {
      font-weight: 400;
    }

    @media (max-width: 767px) {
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
 * Tono de un estado. `listo`, `curso` y `neutro` son un punto con texto; `pendiente` y
 * `critico` resaltan el texto porque piden algo a la persona.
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
      color: #172033;
      font-size: 0.867rem;
      font-weight: 400;
      line-height: 1.4;
      white-space: nowrap;
    }

    :host::before {
      content: '';
      flex: none;
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #98a3b3;
    }

    :host([data-tono='listo'])::before {
      background: #3f7d5c;
    }

    :host([data-tono='curso'])::before {
      background: #1f4e8c;
    }

    :host([data-tono='pendiente']),
    :host([data-tono='critico']) {
      margin-left: -8px;
      max-width: calc(100% + 8px);
      padding: 2px 8px;
      border-radius: 4px;
      font-weight: 500;
    }

    :host([data-tono='pendiente'])::before,
    :host([data-tono='critico'])::before {
      content: none;
    }

    :host([data-tono='pendiente']) {
      background: #fbf0d9;
      color: #6b4409;
    }

    :host([data-tono='critico']) {
      background: #f9e9e7;
      color: #8c2626;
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
      color: #4d596b;
      cursor: pointer;
      transition: background-color 120ms ease;
    }

    :host ::ng-deep > .hueco {
      flex: none;
      width: 32px;
      height: 32px;
    }

    :host ::ng-deep > :is(button, a):hover {
      background: #dfe8f2;
      color: #1f4e8c;
    }

    :host ::ng-deep > [data-peligro]:hover {
      background: #f9e4e4;
      color: #9b2c2c;
    }

    :host ::ng-deep > :is(button, a):focus-visible {
      outline: 2px solid #1f4e8c;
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

    @media (max-width: 767px) {
      :host ::ng-deep > :is(button, a) {
        width: 44px;
        height: 44px;
      }

      :host ::ng-deep > .hueco {
        display: none;
      }
    }
  `,
  host: { '(click)': '$event.stopPropagation()' },
})
export class AccionesFilaComponent {}
