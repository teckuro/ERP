import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
} from '@angular/core';

import { hoyEnSantiago } from '../features/vacaciones/presenters/vacaciones-vista.presenter';
import {
  crearLadera,
  trazoDias,
  trazoFilo,
  trazoGrabado,
  ubicarHoy,
  ubicarPlazos,
} from './acceso-ladera.rules';
import { plazosDelMes } from './plazos-mes.rules';

/** El mes como una ladera grabada, con hoy y los tres plazos en su día. Solo informa: no se pulsa. */
@Component({
  selector: 'app-acceso-mes',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'region', '[attr.aria-label]': 'mes().etiqueta' },
  template: `
    @if (dibujo(); as d) {
      <svg [attr.viewBox]="d.vista" aria-hidden="true">
        <defs>
          <linearGradient
            id="acceso-mes-fondo"
            gradientUnits="userSpaceOnUse"
            [attr.x1]="d.ladera.ancho"
            [attr.y1]="d.ladera.cima"
            [attr.x2]="d.ladera.ancho * 0.55"
            [attr.y2]="d.ladera.alto"
          >
            <stop stop-color="#12707a" />
            <stop offset=".5" stop-color="#0b4c53" />
            <stop offset="1" stop-color="#0a3137" />
          </linearGradient>
          <linearGradient
            id="acceso-mes-grabado"
            gradientUnits="userSpaceOnUse"
            x1="0"
            [attr.x2]="d.ladera.ancho"
            y1="0"
            y2="0"
          >
            <stop stop-color="#bfd8db" stop-opacity="0" />
            <stop offset=".5" stop-color="#bfd8db" stop-opacity=".2" />
            <stop offset="1" stop-color="#e0eef0" stop-opacity=".38" />
          </linearGradient>
        </defs>
        <path class="relleno" [attr.d]="d.relleno" />
        <path class="grabado" [attr.d]="d.grabado" stroke="url(#acceso-mes-grabado)" />
        <path class="filo" pathLength="1" [attr.d]="d.filo" />
        <path class="dias dias--pasados" [attr.d]="d.diasPasados" />
        <path class="dias" [attr.d]="d.diasPorVenir" />
        @if (d.hoy; as hoy) {
          <circle class="hoy" r="4" [attr.cx]="hoy.x" [attr.cy]="hoy.y" />
        }
      </svg>
      <span
        class="mes"
        aria-hidden="true"
        [style.top.px]="d.ladera.suelo + (d.ladera.ancho < 900 ? 28 : 32)"
        >{{ mes().mes }}</span
      >
      @if (d.hoy?.conRotulo && d.hoy; as hoy) {
        <span
          class="rotulo-hoy"
          aria-hidden="true"
          [class.en-subida]="hoy.enSubida"
          [style.left.px]="hoy.x"
          [style.top.px]="hoy.y - 30"
          >Hoy</span
        >
      }
      @for (plazo of d.plazos; track plazo.dia) {
        <div class="plazo" aria-hidden="true" [class.proximo]="plazo.proximo">
          <i [style.left.px]="plazo.x" [style.top.px]="plazo.y"></i>
          @if (plazo.guia) {
            <span
              class="guia"
              [style.left.px]="plazo.x"
              [style.top.px]="plazo.y + 8"
              [style.height.px]="plazo.guia"
            ></span>
          }
          <span class="texto" [style.left.px]="plazo.textoX" [style.top.px]="plazo.textoY">
            <b>{{ plazo.dia }}</b>
            @for (rotulo of plazo.rotulos; track rotulo) {
              <span>{{ rotulo }}</span>
            }
          </span>
        </div>
      }
    }
    <!-- El dibujo no se lee: esta lista dice lo mismo. -->
    <ul>
      @for (plazo of mes().plazos; track plazo.dia) {
        <li>{{ plazo.detalle }}</li>
      }
    </ul>
  `,
  styles: `
    :host {
      position: absolute;
      inset: 0;
      overflow: hidden;
      color: var(--erp-elegido);
      font-size: var(--erp-letra-14);
      line-height: 20px;
      pointer-events: none;
    }
    svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
    }
    path {
      fill: none;
    }
    .relleno {
      fill: url(#acceso-mes-fondo);
    }
    .grabado {
      stroke-width: 0.8;
    }
    .filo {
      stroke: var(--erp-primary-medio);
      stroke-width: 2;
      stroke-dasharray: 1;
      animation: trazar 700ms cubic-bezier(0.2, 0.75, 0.25, 1) 100ms both;
    }
    .dias {
      stroke: var(--erp-primary-linea);
      stroke-opacity: 0.5;
    }
    .dias--pasados {
      stroke: #ffffff;
      stroke-opacity: 1;
    }
    .hoy {
      fill: #ffffff;
      stroke: var(--erp-primary);
      stroke-width: 2;
    }
    .mes,
    .rotulo-hoy,
    .texto,
    .guia,
    i {
      position: absolute;
      white-space: nowrap;
    }
    .mes {
      left: var(--izq);
      color: var(--erp-primary-linea);
    }
    .rotulo-hoy {
      color: var(--erp-primary);
      font-size: var(--erp-letra-13);
      font-weight: 600;
      transform: translateX(-50%);
    }
    .en-subida {
      transform: translateX(-100%);
    }
    .plazo {
      animation: asomar 320ms ease-out both;
    }
    .plazo + .plazo {
      animation-delay: 100ms;
    }
    .plazo + .plazo + .plazo {
      animation-delay: 200ms;
    }
    i {
      box-sizing: border-box;
      width: 14px;
      height: 14px;
      margin: -7px 0 0 -7px;
      border: 2px solid #ffffff;
      border-radius: 50%;
      background: var(--erp-marca);
    }
    .proximo i {
      width: 18px;
      height: 18px;
      margin: -9px 0 0 -9px;
      border: 3px solid var(--erp-primary);
      background: #ffffff;
    }
    .guia {
      width: 1px;
      background: var(--erp-primary-linea);
    }
    .texto {
      font-weight: 500;
    }
    .texto > * {
      display: block;
    }
    b {
      color: #ffffff;
      font-size: var(--erp-letra-24);
      font-variant-numeric: tabular-nums;
      font-weight: 600;
      line-height: 26px;
    }
    ul {
      position: absolute;
      width: 1px;
      height: 1px;
      margin: 0;
      padding: 0;
      overflow: hidden;
      clip-path: inset(50%);
    }
    @keyframes trazar {
      from {
        stroke-dashoffset: 1;
      }
    }
    @keyframes asomar {
      from {
        opacity: 0;
      }
    }
    @container acceso (max-width: 899px) and (max-height: 560px) {
      :host {
        display: none;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .filo,
      .plazo {
        animation: none;
      }
    }
  `,
})
export class AccesoMesComponent {
  readonly fecha = input(hoyEnSantiago(new Date()));
  /** Con un formulario largo, en celular la ladera sube menos. */
  readonly baja = input(false);

  private readonly tamano = signal<{ ancho: number; alto: number } | null>(null);
  protected readonly mes = computed(() => plazosDelMes(this.fecha()));

  protected readonly dibujo = computed(() => {
    const { hoy, diasDelMes, plazos } = this.mes();
    const tamano = this.tamano();
    if (!tamano) return null;
    const ladera = crearLadera(tamano.ancho, tamano.alto, diasDelMes, this.baja());
    const filo = trazoFilo(ladera);
    return {
      ladera,
      filo,
      vista: `0 0 ${ladera.ancho} ${ladera.alto}`,
      relleno: `${filo}V${ladera.alto}H-4Z`,
      grabado: trazoGrabado(ladera),
      diasPasados: trazoDias(ladera, 1, hoy),
      diasPorVenir: trazoDias(ladera, hoy + 1, diasDelMes),
      hoy: ubicarHoy(ladera, plazos, hoy),
      plazos: ubicarPlazos(ladera, plazos, hoy),
    };
  });

  constructor() {
    const elemento = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destruir = inject(DestroyRef);
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') return;
      const observador = new ResizeObserver(([{ contentRect }]) => {
        const { width, height } = contentRect;
        if (width && height) this.tamano.set({ ancho: width, alto: height });
      });
      observador.observe(elemento);
      destruir.onDestroy(() => observador.disconnect());
    });
  }
}
