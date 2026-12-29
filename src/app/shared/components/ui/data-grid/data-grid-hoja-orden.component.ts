import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  ElementRef,
  inject,
  input,
  OnDestroy,
  output,
  viewChild,
} from '@angular/core';
import { LucideAngularModule, XIcon } from 'lucide-angular';

import { retenerFoco } from '../feedback/trampa-foco.util';
import type { OpcionOrden } from './data-grid-filtros.rules';

/** Hoja que sube desde abajo en celular para elegir el orden de la lista. */
@Component({
  selector: 'app-grid-hoja-orden',
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'alPulsarEscape($event)' },
  template: `
    <div class="velo" (click)="cerrar.emit()"></div>
    <section #hoja role="dialog" aria-modal="true" aria-labelledby="orden-titulo" tabindex="-1">
      <header>
        <h2 id="orden-titulo">Ordenar por</h2>
        <button type="button" class="x" aria-label="Cerrar" (click)="cerrar.emit()">
          <lucide-icon [img]="equis" aria-hidden="true" />
        </button>
      </header>
      <div class="opciones" role="radiogroup" aria-labelledby="orden-titulo">
        @for (orden of opciones(); track orden.columnId + orden.direction) {
          <label>
            <input
              type="radio"
              name="grid-orden"
              [checked]="orden.columnId === columna() && orden.direction === direccion()"
              (change)="elegir.emit(orden)"
            />
            {{ orden.label }}
          </label>
        }
      </div>
      <footer><button type="button" class="listo" (click)="cerrar.emit()">Listo</button></footer>
    </section>
  `,
  styles: `
    :host {
      position: fixed;
      inset: 0;
      z-index: 900;
      display: block;
      color: var(--erp-tinta);
    }

    .velo {
      position: absolute;
      inset: 0;
      background: rgba(13, 40, 46, 0.32);
      animation: velo-entra 220ms ease-out;
    }

    section {
      position: absolute;
      inset: auto 0 0;
      display: flex;
      flex-direction: column;
      max-height: 85%;
      border-radius: 12px 12px 0 0;
      background: #ffffff;
      outline: 0;
      animation: hoja-entra 280ms cubic-bezier(0.2, 0.8, 0.2, 1);
    }

    @keyframes velo-entra {
      from {
        opacity: 0;
      }
    }

    @keyframes hoja-entra {
      from {
        transform: translateY(100%);
      }
    }

    header {
      display: flex;
      flex: none;
      align-items: center;
      justify-content: space-between;
      padding: 6px 4px 0 16px;
    }

    h2 {
      margin: 0;
      font-size: var(--erp-letra-18);
      font-weight: 650;
    }

    .x {
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--erp-tinta-3);
    }

    .x lucide-icon {
      width: 18px;
      height: 18px;
    }

    .opciones {
      flex: 0 1 auto;
      min-height: 0;
      overflow: auto;
      padding: 0 8px;
    }

    label {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 46px;
      padding: 0 8px;
      border-radius: 6px;
      font-size: var(--erp-letra-14);
    }

    label:has(:checked) {
      background: var(--erp-elegido);
      color: var(--erp-primary);
      font-weight: 600;
    }

    input {
      flex: none;
      width: 18px;
      height: 18px;
      margin: 0;
      accent-color: var(--erp-primary);
    }

    footer {
      flex: none;
      padding: 12px 16px calc(12px + env(safe-area-inset-bottom, 0px));
    }

    .listo {
      width: 100%;
      height: 46px;
      border: 0;
      border-radius: 6px;
      background: var(--erp-primary);
      color: #ffffff;
      font-size: var(--erp-letra-16);
      font-weight: 600;
    }

    :is(button, input):focus-visible {
      outline: 2px solid var(--erp-primary);
      outline-offset: 2px;
    }

    @media (prefers-reduced-motion: reduce) {
      .velo,
      section {
        animation: none;
      }
    }
  `,
})
export class DataGridHojaOrdenComponent implements AfterViewInit, OnDestroy {
  readonly opciones = input.required<readonly OpcionOrden[]>();
  readonly columna = input('');
  readonly direccion = input<'asc' | 'desc'>('asc');
  readonly elegir = output<OpcionOrden>();
  readonly cerrar = output<void>();

  readonly equis = XIcon;
  private readonly documento = inject(DOCUMENT);
  private readonly hoja = viewChild.required<ElementRef<HTMLElement>>('hoja');
  private origen: HTMLElement | null = null;
  private soltarFoco?: () => void;

  ngAfterViewInit(): void {
    this.origen = this.documento.activeElement as HTMLElement | null;
    this.soltarFoco = retenerFoco(this.hoja().nativeElement);
    this.hoja().nativeElement.focus({ preventScroll: true });
  }

  ngOnDestroy(): void {
    this.soltarFoco?.();
    this.origen?.focus({ preventScroll: true });
  }

  alPulsarEscape(evento: Event): void {
    if (evento.defaultPrevented) return;
    evento.preventDefault();
    this.cerrar.emit();
  }
}
