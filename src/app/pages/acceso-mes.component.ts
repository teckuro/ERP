import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { hoyEnSantiago } from '../features/vacaciones/presenters/vacaciones-vista.presenter';
import { curvaDelMes } from './plazos-mes.rules';

/** El mes como una ladera, con los tres plazos en su día. Solo informa: no se pulsa. */
@Component({
  selector: 'app-acceso-mes',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'region', '[attr.aria-label]': 'curva().etiqueta' },
  template: `
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="acceso-mes-fondo" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#1f4e8c" />
          <stop offset=".6" stop-color="#183b64" />
          <stop offset="1" stop-color="#14304f" />
        </linearGradient>
      </defs>
      <path d="M-4 76H30Q65 76 100 6L104 -2V104H-4Z" fill="url(#acceso-mes-fondo)" />
      <path class="riel" d="M-4 76H30Q65 76 100 6L104 -2" />
    </svg>
    @for (punto of curva().dias; track punto.dia) {
      <i class="dia" [style.--x]="punto.x" [style.--y]="punto.y"></i>
    }
    <span class="mes" aria-hidden="true">{{ curva().mes }}</span>
    <ul>
      @for (plazo of curva().plazos; track plazo.dia) {
        <li
          [class.junto]="plazo.junto"
          [class.arriba]="plazo.arriba"
          [style.--x]="plazo.x"
          [style.--y]="plazo.y"
          [style.--abajo]="plazo.lineasAbajo"
        >
          <b aria-hidden="true">{{ plazo.dia }}</b>
          <span class="rotulo" aria-hidden="true">
            @for (rotulo of plazo.rotulos; track rotulo) {
              <span>{{ rotulo }}</span>
            }
          </span>
          <span class="sr">{{ plazo.detalle }}</span>
        </li>
      }
    </ul>
  `,
  styles: `
    :host {
      --bola: 40px;
      position: absolute;
      right: 0;
      bottom: 0;
      left: 0;
      height: var(--alto);
      color: #ffffff;
      font-size: 14px;
      line-height: 20px;
      pointer-events: none;
    }
    svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      overflow: visible;
    }
    .riel {
      fill: none;
      stroke: #3a6ba8;
      stroke-width: 16;
      vector-effect: non-scaling-stroke;
    }
    .mes {
      position: absolute;
      bottom: calc(24% - var(--bola) / 2 - 25px);
      left: var(--izq);
      color: #cfdff0;
    }
    .dia,
    li {
      position: absolute;
      bottom: calc(var(--y) * 1%);
      left: calc(var(--x) * 1%);
    }
    .dia {
      width: 4px;
      height: 4px;
      margin: 0 0 -2px -2px;
      border-radius: 50%;
      background: #bcd3ec;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      width: 0;
      height: 0;
      font-weight: 500;
      text-align: center;
      white-space: nowrap;
    }
    b {
      position: absolute;
      top: 0;
      left: 0;
      display: grid;
      place-items: center;
      box-sizing: border-box;
      width: var(--bola);
      height: var(--bola);
      margin: calc(var(--bola) / -2) 0 0 calc(var(--bola) / -2);
      border: 3px solid #3a6ba8;
      border-radius: 50%;
      background: #ffffff;
      color: #14304f;
      font-size: 18px;
      font-variant-numeric: tabular-nums;
      font-weight: 700;
    }
    .rotulo {
      position: absolute;
      top: calc(var(--bola) / 2 + 9px + var(--abajo) * 20px);
      left: 0;
      /* Centrado en el día; si es de los últimos, se corre para no salir de la pantalla. */
      transform: translateX(min(-50%, calc(100cqw - var(--x) * 1cqw - 100% - 8px)));
    }
    .rotulo > span {
      display: block;
    }
    .sr {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
    @container acceso (max-width: 899px) {
      .junto {
        --bola: 30px;
      }
      .junto b {
        font-size: 15px;
      }
      .arriba .rotulo {
        top: auto;
        bottom: calc(var(--bola) / 2 + 5px);
        color: #14304f;
        transform: translateX(-85%);
      }
    }
    @container acceso (min-width: 600px) {
      :host {
        --bola: 44px;
        font-size: 15px;
      }
      .riel {
        stroke-width: 20;
      }
      .dia {
        width: 5px;
        height: 5px;
        margin: 0 0 -2.5px -2.5px;
      }
      .mes {
        bottom: calc(24% - var(--bola) / 2 - 29px);
      }
      .rotulo {
        top: calc(var(--bola) / 2 + 9px);
      }
    }
    @container acceso (max-width: 899px) and (max-height: 560px) {
      :host {
        display: none;
      }
    }
  `,
})
export class AccesoMesComponent {
  readonly hoy = input(hoyEnSantiago(new Date()));
  protected readonly curva = computed(() => curvaDelMes(this.hoy()));
}
