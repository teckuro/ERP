import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import type { GraficoCosto } from '../../rules/resumen-costo-mes.rules';

/** Costo de los últimos 12 meses sobre la franja de lo habitual. Cada mes se aprieta completo. */
@Component({
  selector: 'app-grafico-costo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="leyenda" aria-hidden="true">
      @if (grafico().franja) {
        <span><i class="habitual"></i>Lo habitual</span>
      }
      <span><i></i>Sin cerrar</span>
    </div>
    <div class="grafico">
      @for (eje of grafico().ejes; track eje.etiqueta) {
        <div class="eje" [style.top.px]="eje.y">
          <span>{{ eje.etiqueta }}</span>
        </div>
      }
      <div class="lienzo" role="group" aria-label="Costo de cada mes" (keydown)="alTeclear($event)">
        <svg viewBox="0 0 1200 184" preserveAspectRatio="none" aria-hidden="true">
          <path class="franja" [attr.d]="grafico().franja" />
          <path class="linea" [attr.d]="grafico().linea" />
        </svg>
        @if (guia(); as guia) {
          <div
            class="guia"
            [style.left.%]="guia.x"
            [style.top.px]="guia.y"
            [style.height.px]="160 - guia.y"
          ></div>
        }
        @for (punto of grafico().puntos; track punto.periodoYm) {
          <button
            type="button"
            [class.abierto]="punto.estado === 'abierto'"
            [class.nada]="punto.total <= 0"
            [class.inicio]="$index < 2"
            [class.fin]="$index > 9"
            [attr.data-mes]="punto.periodoYm"
            [attr.aria-pressed]="punto.periodoYm === elegido()"
            [attr.aria-label]="punto.descripcion"
            (click)="elegir.emit(punto.periodoYm)"
          >
            <i [style.top.px]="punto.y"></i>
            <em aria-hidden="true" [style.top.px]="punto.y > 34 ? punto.y - 32 : punto.y + 12">{{
              punto.monto
            }}</em>
            <span>{{ punto.etiqueta }}</span>
          </button>
        }
      </div>
    </div>
  `,
  styleUrl: './grafico-costo.component.css',
})
export class GraficoCostoComponent {
  readonly grafico = input.required<GraficoCosto>();
  readonly elegido = input.required<string>();
  readonly elegir = output<string>();

  readonly guia = computed(() => {
    const { puntos } = this.grafico();
    const i = puntos.findIndex(({ periodoYm }) => periodoYm === this.elegido());
    return i < 0 ? null : { x: ((i + 0.5) / puntos.length) * 100, y: puntos[i].y };
  });

  /** Las flechas pasan de un mes al otro, además del Tab. */
  alTeclear(evento: KeyboardEvent): void {
    const paso = { ArrowLeft: -1, ArrowRight: 1 }[evento.key];
    const boton = evento.target as HTMLElement;
    const otro = paso === -1 ? boton.previousElementSibling : boton.nextElementSibling;
    if (!paso || !(otro instanceof HTMLButtonElement)) return;
    evento.preventDefault();
    otro.focus();
    otro.click();
  }
}
