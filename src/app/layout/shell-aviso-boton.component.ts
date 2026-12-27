import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
} from '@angular/core';
import { BellIcon, LucideAngularModule, XIcon } from 'lucide-angular';

import { ShellPageContextService, type ShellAviso } from './shell-page-context.service';

/**
 * Campana de la cabecera: el aviso de la pantalla actual. En móvil no se usa,
 * porque ahí el aviso va en la franja (`ShellAvisoFranjaComponent`).
 */
@Component({
  selector: 'app-shell-aviso-boton',
  standalone: true,
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.is-abierto]': 'abierto()',
    '(document:click)': 'cerrarSiEsAfuera($event)',
    '(document:keydown.escape)': 'cerrar()',
  },
  template: `
    @if (aviso() !== undefined) {
      <button
        type="button"
        class="aviso-btn"
        [class.aviso-btn--hay]="!!aviso()"
        aria-haspopup="dialog"
        [attr.aria-expanded]="abierto()"
        [attr.aria-label]="nombreBoton()"
        [title]="nombreBoton()"
        (click)="abierto.set(!abierto())"
      >
        <lucide-icon [img]="campana" aria-hidden="true"></lucide-icon>
        @if (aviso()?.cantidad; as cantidad) {
          <span>{{ cantidad }}</span>
        }
      </button>
      @if (abierto()) {
        <section class="aviso-panel" role="dialog" aria-label="Avisos">
          @if (aviso(); as a) {
            <div class="aviso-panel__cab">
              <p class="aviso-panel__contexto">{{ a.contexto }}</p>
              <button
                type="button"
                class="aviso-panel__x"
                aria-label="Cerrar"
                title="Cerrar"
                (click)="cerrar()"
              >
                <lucide-icon [img]="equis" aria-hidden="true"></lucide-icon>
              </button>
            </div>
            <p class="aviso-panel__titulo">{{ a.titulo }}</p>
            @if (a.detalle) {
              <p class="aviso-panel__detalle">{{ a.detalle }}</p>
            }
            @if (a.accion; as accion) {
              <button type="button" class="aviso-panel__accion" (click)="ejecutar(a)">
                {{ accion.label }}
              </button>
            }
          } @else {
            <p class="aviso-panel__detalle">No hay nada pendiente en esta pantalla.</p>
          }
        </section>
      }
    }
  `,
  styles: [
    `
      :host {
        position: relative;
        display: block;
      }

      .aviso-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        min-width: 36px;
        height: 36px;
        padding: 0 9px;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: #5b6678;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
      }

      .aviso-btn:hover,
      .aviso-btn[aria-expanded='true'] {
        background: #eef2f7;
        color: #172033;
      }

      .aviso-btn--hay {
        background: #fbf0d9;
        color: #6b4409;
      }

      .aviso-btn--hay:hover,
      .aviso-btn--hay[aria-expanded='true'] {
        background: #f6e3b8;
        color: #6b4409;
      }

      .aviso-btn lucide-icon {
        width: 17px;
        height: 17px;
      }

      .aviso-btn:focus-visible,
      .aviso-panel button:focus-visible {
        outline: 2px solid var(--erp-primary, #1f4e8c);
        outline-offset: 2px;
      }

      .aviso-panel {
        position: absolute;
        top: calc(100% + 6px);
        right: 0;
        z-index: 30;
        box-sizing: border-box;
        width: 336px;
        padding: 14px 16px 16px;
        border: 1px solid #d5dbe3;
        border-radius: 8px;
        background: #ffffff;
        box-shadow: 0 12px 32px rgba(20, 48, 79, 0.18);
        color: #172033;
        font-size: 14px;
        line-height: 20px;
      }

      .aviso-panel p {
        margin: 0;
      }

      .aviso-panel__cab {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 8px;
      }

      .aviso-panel__contexto,
      .aviso-panel__detalle {
        color: #4d596b;
        font-size: 13px;
      }

      .aviso-panel__x {
        display: grid;
        width: 28px;
        height: 28px;
        margin: -4px -6px 0 0;
        padding: 0;
        place-items: center;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: #5b6678;
        cursor: pointer;
      }

      .aviso-panel__x:hover {
        background: #eef2f7;
        color: #172033;
      }

      .aviso-panel__x lucide-icon {
        width: 16px;
        height: 16px;
      }

      .aviso-panel__titulo {
        font-size: 15px;
        font-weight: 600;
      }

      .aviso-panel__detalle {
        padding-top: 4px;
      }

      .aviso-panel__accion {
        min-height: 36px;
        margin-top: 12px;
        padding: 0 16px;
        border: 0;
        border-radius: 6px;
        background: #1f4e8c;
        color: #ffffff;
        font: inherit;
        font-weight: 500;
        cursor: pointer;
      }

      .aviso-panel__accion:hover {
        background: #193f72;
      }

      @media (max-width: 767px) {
        :host {
          display: none;
        }
      }
    `,
  ],
})
export class ShellAvisoBotonComponent {
  readonly campana = BellIcon;
  readonly equis = XIcon;
  readonly aviso = inject(ShellPageContextService).aviso;
  readonly nombreBoton = computed(() => {
    const aviso = this.aviso();
    return aviso ? `Ver aviso: ${aviso.titulo}` : 'Sin avisos';
  });
  readonly abierto = signal(false);
  private readonly raiz: ElementRef<HTMLElement> = inject(ElementRef);

  cerrar(): void {
    this.abierto.set(false);
  }

  cerrarSiEsAfuera(evento: Event): void {
    if (this.abierto() && !evento.composedPath().includes(this.raiz.nativeElement)) this.cerrar();
  }

  ejecutar(aviso: ShellAviso): void {
    this.cerrar();
    aviso.accion?.ejecutar();
  }
}
