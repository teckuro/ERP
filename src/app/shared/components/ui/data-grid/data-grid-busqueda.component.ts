import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  DOCUMENT,
  ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { LucideAngularModule, SearchIcon, XIcon } from 'lucide-angular';

/** Búsqueda de la grilla, siempre a la vista. La tecla «/» lleva a ella. */
@Component({
  selector: 'app-grid-busqueda',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <lucide-icon class="lupa" [img]="lupa" aria-hidden="true" />
    <input
      #campo
      type="search"
      autocomplete="off"
      aria-keyshortcuts="/"
      [value]="valor()"
      [placeholder]="ejemplo()"
      [attr.aria-label]="ejemplo()"
      (input)="escribir.emit(campo.value)"
    />
    @if (valor()) {
      <button type="button" aria-label="Borrar la búsqueda" title="Borrar" (click)="limpiar()">
        <lucide-icon [img]="equis" aria-hidden="true" />
      </button>
    } @else {
      <kbd aria-hidden="true">/</kbd>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: flex;
      flex: 0 1 420px;
      align-items: center;
      min-width: 0;
    }

    input {
      box-sizing: border-box;
      width: 100%;
      height: 38px;
      padding: 0 38px;
      border: 1px solid var(--erp-borde);
      border-radius: 6px;
      background: #ffffff;
      color: var(--erp-tinta);
      font-size: var(--erp-letra-14);
      outline: none;
      appearance: none;
    }

    input::placeholder {
      color: var(--erp-tinta-3);
      opacity: 1;
    }

    input::-webkit-search-cancel-button {
      display: none;
    }

    input:focus {
      border-color: var(--erp-primary);
      outline: 1px solid var(--erp-primary);
    }

    .lupa,
    kbd {
      position: absolute;
      pointer-events: none;
    }

    .lupa {
      left: 12px;
      width: 17px;
      height: 17px;
      color: var(--erp-tinta-3);
    }

    kbd {
      right: 14px;
      color: var(--erp-tinta-3);
      font: inherit;
    }

    button {
      position: absolute;
      right: 3px;
      display: grid;
      place-items: center;
      width: 32px;
      height: 32px;
      padding: 0;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--erp-tinta-3);
      cursor: pointer;
    }

    button:hover {
      background: var(--erp-elegido);
      color: var(--erp-primary);
    }

    button:focus-visible {
      outline: 2px solid var(--erp-primary);
      outline-offset: -2px;
    }

    button lucide-icon {
      width: 17px;
      height: 17px;
    }

    @media (max-width: 1024px) {
      input {
        height: 44px;
        font-size: var(--erp-letra-16);
      }

      button {
        right: 0;
        width: 44px;
        height: 44px;
      }
    }

    @media (max-width: 767px) {
      kbd {
        display: none;
      }

      input {
        padding-right: 12px;
      }

      input:not(:placeholder-shown) {
        padding-right: 44px;
      }
    }
  `,
})
export class DataGridBusquedaComponent {
  readonly valor = input('');
  readonly ejemplo = input('Buscar');
  readonly escribir = output<string>();
  readonly borrar = output<void>();

  readonly lupa = SearchIcon;
  readonly equis = XIcon;
  private readonly campo = viewChild.required<ElementRef<HTMLInputElement>>('campo');
  private readonly documento = inject(DOCUMENT);

  constructor() {
    // Escucha directa: con un enlace de Angular, cada tecla de la app revisaría la grilla.
    const alPulsar = (evento: KeyboardEvent) => this.alPulsarBarra(evento);
    this.documento.addEventListener('keydown', alPulsar);
    inject(DestroyRef).onDestroy(() => this.documento.removeEventListener('keydown', alPulsar));
  }

  enfocar(): void {
    this.campo().nativeElement.focus();
  }

  limpiar(): void {
    this.borrar.emit();
    this.enfocar();
  }

  private alPulsarBarra(evento: KeyboardEvent): void {
    if (evento.key !== '/' || evento.defaultPrevented) return;
    if (evento.ctrlKey || evento.metaKey || evento.altKey) return;
    const destino = evento.target;
    if (
      destino instanceof HTMLElement &&
      (destino.isContentEditable || destino.closest('input, textarea, select, [contenteditable]'))
    ) {
      return;
    }
    // Con una ventana o un panel abierto, la lista está detrás.
    if (this.documento.querySelector('[aria-modal="true"]')) return;
    evento.preventDefault();
    this.enfocar();
    this.campo().nativeElement.select();
  }
}
