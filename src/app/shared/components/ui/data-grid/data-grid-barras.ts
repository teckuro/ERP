import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  ArrowDownUpIcon,
  ChevronDownIcon,
  LucideAngularModule,
  Settings2Icon,
  XIcon,
} from 'lucide-angular';

import { cuantasCaben, type EtiquetaFiltro } from './data-grid-filtros.rules';

export interface FiltroPrincipal {
  id: string;
  label: string;
  puesto: boolean;
}

/** Botones de filtros sobre la lista: los más usados y «Filtros» con la cantidad puesta. */
@Component({
  selector: 'app-grid-botones-filtros',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'group', 'aria-label': 'Filtrar' },
  template: `
    @for (filtro of principales(); track filtro.id) {
      <button
        type="button"
        class="uno"
        [class.puesto]="filtro.puesto"
        aria-haspopup="dialog"
        [attr.data-filtro]="filtro.id"
        (click)="abrir.emit(filtro.id)"
      >
        {{ filtro.label }}
        <lucide-icon [img]="flecha" aria-hidden="true" />
      </button>
    }
    <button
      type="button"
      class="todos"
      data-abre-filtros
      [class.puesto]="cantidad() > 0"
      aria-haspopup="dialog"
      [attr.aria-expanded]="abierto()"
      (click)="abrir.emit(null)"
    >
      <lucide-icon [img]="ajustes" aria-hidden="true" />
      Filtros
      @if (cantidad()) {
        <span class="cantidad">{{ cantidad() }}</span>
      }
    </button>
  `,
  styles: `
    :host {
      display: flex;
      flex: none;
      gap: 4px;
      margin-left: auto;
    }

    button {
      display: flex;
      align-items: center;
      height: 32px;
      border: 1px solid transparent;
      border-radius: 6px;
      background: transparent;
      color: var(--erp-tinta);
      font-size: var(--erp-letra-14);
      font-weight: 500;
      white-space: nowrap;
      cursor: pointer;
    }

    button:hover {
      background: var(--erp-elegido);
      color: var(--erp-primary);
    }

    button:focus-visible {
      outline: 2px solid var(--erp-primary);
      outline-offset: 1px;
    }

    .uno {
      gap: 3px;
      padding: 0 6px 0 10px;
    }

    .uno lucide-icon {
      width: 15px;
      height: 15px;
    }

    .todos {
      gap: 7px;
      margin-left: 8px;
      padding: 0 12px 0 9px;
      border-color: var(--erp-borde);
      border-radius: 7px;
      color: var(--erp-tinta);
      font-weight: 600;
    }

    .todos lucide-icon {
      width: 16px;
      height: 16px;
    }

    .puesto {
      color: var(--erp-primary);
      font-weight: 600;
    }

    .todos.puesto {
      border-color: var(--erp-primary);
    }

    .cantidad {
      min-width: 19px;
      padding: 0 5px;
      border-radius: 10px;
      background: var(--erp-primary);
      color: #ffffff;
      font-size: var(--erp-letra-12);
      line-height: 19px;
      text-align: center;
    }

    @media (max-width: 1024px) {
      button {
        height: 44px;
      }

      .uno:not(:first-child) {
        display: none;
      }
    }

    @media (max-width: 767px) {
      :host {
        display: none;
      }
    }
  `,
})
export class DataGridBotonesFiltrosComponent {
  readonly principales = input.required<readonly FiltroPrincipal[]>();
  readonly cantidad = input(0);
  readonly abierto = input(false);
  /** El filtro en que se abre el panel; `null` si se abre sin elegir uno. */
  readonly abrir = output<string | null>();
  readonly flecha = ChevronDownIcon;
  readonly ajustes = Settings2Icon;
}

/** Filtros puestos, siempre en una línea. Los que no caben quedan en «+N más». */
@Component({
  selector: 'app-grid-etiquetas',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'group', 'aria-label': 'Filtros puestos' },
  template: `
    @for (etiqueta of etiquetas(); track etiqueta.id) {
      <span class="etiqueta">
        <button
          type="button"
          class="abre"
          title="Cambiar"
          aria-haspopup="dialog"
          (click)="abrir.emit(etiqueta.id)"
        >
          {{ etiqueta.label }}: <b>{{ etiqueta.valor }}</b>
        </button>
        <button
          type="button"
          class="quita"
          title="Quitar"
          [attr.data-quita]="etiqueta.id"
          [attr.aria-label]="'Quitar ' + etiqueta.label"
          (click)="quitar.emit(etiqueta.id)"
        >
          <lucide-icon [img]="equis" aria-hidden="true" />
        </button>
      </span>
    }
    @if (ocultas()) {
      <button
        type="button"
        class="resto"
        aria-haspopup="dialog"
        [attr.aria-label]="'Ver ' + ocultas() + ' más en Filtros'"
        (click)="abrir.emit(null)"
      >
        +{{ ocultas() }}<span class="ancho">&nbsp;más</span>
      </button>
    }
    <button type="button" class="limpia ancho" (click)="quitarTodos.emit()">Quitar todos</button>
  `,
  styles: `
    :host {
      display: flex;
      flex: none;
      align-items: center;
      gap: 6px;
      overflow: hidden;
      padding: 3px var(--data-grid-gutter, 28px) 9px;
      background: #ffffff;
    }

    .etiqueta {
      display: flex;
      flex: none;
      align-items: center;
      max-width: min(320px, 70vw);
      height: 28px;
      border-radius: 6px;
      background: var(--erp-elegido);
      color: var(--erp-primary);
      animation: etiqueta-entra 220ms cubic-bezier(0.2, 0.8, 0.2, 1);
    }

    .etiqueta[hidden] {
      display: none;
    }

    @keyframes etiqueta-entra {
      from {
        opacity: 0;
        transform: translateY(-6px);
      }
    }

    button {
      flex: none;
      height: 100%;
      padding: 0;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--erp-primary);
      font-size: var(--erp-letra-13);
      white-space: nowrap;
      cursor: pointer;
    }

    button:focus-visible {
      outline: 2px solid var(--erp-primary);
      outline-offset: -2px;
    }

    .abre {
      flex: 0 1 auto;
      min-width: 0;
      overflow: hidden;
      padding: 0 2px 0 10px;
      text-overflow: ellipsis;
    }

    .abre b {
      font-weight: 600;
    }

    .abre:hover,
    .limpia:hover {
      text-decoration: underline;
      text-underline-offset: 3px;
    }

    .quita {
      display: grid;
      place-items: center;
      width: 28px;
    }

    .quita:hover {
      background: var(--erp-elegido);
    }

    .quita lucide-icon {
      width: 15px;
      height: 15px;
    }

    .resto {
      height: 28px;
      padding: 0 10px;
      border: 1px solid var(--erp-borde);
      font-weight: 600;
    }

    .limpia {
      height: 28px;
      margin-left: 4px;
      padding: 0 4px;
      font-weight: 600;
    }

    @media (max-width: 1024px) {
      .etiqueta,
      .resto,
      .limpia {
        height: 44px;
      }

      .quita {
        width: 44px;
      }

      button {
        font-size: var(--erp-letra-14);
      }
    }

    @media (max-width: 767px) {
      :host {
        gap: 8px;
      }

      .etiqueta {
        max-width: calc(100vw - 100px);
      }

      .resto {
        min-width: 44px;
      }

      .ancho {
        display: none;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .etiqueta {
        animation: none;
      }
    }
  `,
})
export class DataGridEtiquetasComponent {
  readonly etiquetas = input.required<readonly EtiquetaFiltro[]>();
  readonly abrir = output<string | null>();
  readonly quitar = output<string>();
  readonly quitarTodos = output<void>();
  readonly equis = XIcon;
  readonly ocultas = signal(0);

  private readonly ancho = signal(0);
  private readonly franja = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    if (typeof ResizeObserver === 'function') {
      const observador = new ResizeObserver(() => this.ancho.set(this.franja.clientWidth));
      observador.observe(this.franja);
      inject(DestroyRef).onDestroy(() => observador.disconnect());
    }
    // Se mide con todas a la vista y se esconden las que sobran antes de pintar.
    afterRenderEffect(() => {
      this.etiquetas();
      this.ancho();
      this.acomodar();
    });
  }

  private acomodar(): void {
    const piezas = [...this.franja.querySelectorAll<HTMLElement>('.etiqueta')];
    piezas.forEach((pieza) => (pieza.hidden = false));
    const estilo = getComputedStyle(this.franja);
    const relleno = parseFloat(estilo.paddingLeft) + parseFloat(estilo.paddingRight);
    const espacio = parseFloat(estilo.columnGap) || 6;
    const limpia = this.franja.querySelector<HTMLElement>('.limpia')?.offsetWidth ?? 0;
    const disponible = this.franja.clientWidth - (relleno || 0) - (limpia ? limpia + 10 : 0);
    // Sin medidas (fuera de pantalla) se dejan todas: las corta el borde de la franja.
    const caben =
      disponible > 0
        ? cuantasCaben(
            piezas.map((pieza) => pieza.offsetWidth),
            disponible,
            espacio,
            limpia ? 78 : 52,
          )
        : piezas.length;
    piezas.forEach((pieza, i) => (pieza.hidden = i >= caben));
    this.ocultas.set(piezas.length - caben);
  }
}

/** En celular, abajo y siempre al alcance del pulgar. */
@Component({
  selector: 'app-grid-barra-movil',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'group', 'aria-label': 'Filtrar y ordenar' },
  template: `
    @if (conFiltros()) {
      <button
        type="button"
        data-abre-filtros
        aria-haspopup="dialog"
        [class.puesto]="cantidad() > 0"
        (click)="filtros.emit()"
      >
        <lucide-icon [img]="ajustes" aria-hidden="true" />
        Filtros
        @if (cantidad()) {
          <span class="cantidad">{{ cantidad() }}</span>
        }
      </button>
    }
    @if (conOrden()) {
      <button type="button" aria-haspopup="dialog" (click)="ordenar.emit()">
        <lucide-icon [img]="flechas" aria-hidden="true" />
        Ordenar
      </button>
    }
  `,
  styles: `
    :host {
      display: none;
    }

    @media (max-width: 767px) {
      :host {
        position: sticky;
        bottom: 0;
        z-index: 13;
        display: flex;
        flex: none;
        gap: 10px;
        padding: 6px 16px calc(6px + env(safe-area-inset-bottom, 0px));
        border-top: 1px solid var(--erp-linea);
        background: #ffffff;
      }
    }

    button {
      display: flex;
      flex: 1;
      align-items: center;
      justify-content: center;
      gap: 9px;
      height: 44px;
      border: 1px solid var(--erp-borde);
      border-radius: 7px;
      background: #ffffff;
      color: var(--erp-tinta);
      font-size: var(--erp-letra-16);
      font-weight: 600;
      cursor: pointer;
    }

    button:active {
      background: var(--erp-elegido);
    }

    button:focus-visible {
      outline: 2px solid var(--erp-primary);
      outline-offset: 1px;
    }

    .puesto {
      border-color: var(--erp-primary);
      color: var(--erp-primary);
    }

    lucide-icon {
      width: 17px;
      height: 17px;
    }

    .cantidad {
      min-width: 20px;
      padding: 0 5px;
      border-radius: 10px;
      background: var(--erp-primary);
      color: #ffffff;
      font-size: var(--erp-letra-12);
      line-height: 20px;
      text-align: center;
    }
  `,
})
export class DataGridBarraMovilComponent {
  readonly cantidad = input(0);
  readonly conFiltros = input(true);
  readonly conOrden = input(true);
  readonly filtros = output<void>();
  readonly ordenar = output<void>();
  readonly ajustes = Settings2Icon;
  readonly flechas = ArrowDownUpIcon;
}
