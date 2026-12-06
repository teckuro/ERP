import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ChevronLeftIcon, ChevronRightIcon, LucideAngularModule, XIcon } from 'lucide-angular';

import { etiquetaPeriodoDesdeYm, PeriodoActivoService } from '../core/services/periodo-activo.service';
import { ShellPanelPresenciaService } from './shell-panel-presencia.service';

const MESES: readonly { value: string; label: string; corto: string }[] = [
  { value: '01', label: 'Enero', corto: 'Ene' },
  { value: '02', label: 'Febrero', corto: 'Feb' },
  { value: '03', label: 'Marzo', corto: 'Mar' },
  { value: '04', label: 'Abril', corto: 'Abr' },
  { value: '05', label: 'Mayo', corto: 'May' },
  { value: '06', label: 'Junio', corto: 'Jun' },
  { value: '07', label: 'Julio', corto: 'Jul' },
  { value: '08', label: 'Agosto', corto: 'Ago' },
  { value: '09', label: 'Septiembre', corto: 'Sep' },
  { value: '10', label: 'Octubre', corto: 'Oct' },
  { value: '11', label: 'Noviembre', corto: 'Nov' },
  { value: '12', label: 'Diciembre', corto: 'Dic' },
];

/** Filas de la grilla: un trimestre por fila. */
const TRIMESTRES = [0, 1, 2, 3].map((t) => ({ etiqueta: `T${t + 1}`, meses: MESES.slice(t * 3, t * 3 + 3) }));

/** Rango navegable del selector de año (relativo al año en curso). */
const ANIOS_ATRAS = 10;
const ANIOS_ADELANTE = 3;

const AVISO_AL_APLICAR = {
  aplica: 'Al aplicar, esta pantalla se recarga con el mes elegido.',
  inicial: 'Esta pantalla tiene su propio selector; el mes se usará como valor inicial.',
  'no-aplica': 'Esta pantalla no depende del mes; el cambio se usará en las demás.',
} as const;

/**
 * Modal para elegir el período de trabajo (patrón selección → confirmación).
 * Usa `<dialog>` nativo con `showModal()`: queda en la capa superior del
 * navegador (sobre sidebar y header), bloquea el fondo y maneja Escape.
 */
@Component({
  selector: 'app-periodo-trabajo-modal',
  standalone: true,
  imports: [LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog
      #dialogo
      class="erp-periodo-modal"
      aria-labelledby="erp-periodo-modal-titulo"
      aria-describedby="erp-periodo-modal-desc"
      (cancel)="onCancelNativo($event)"
      (click)="onClickDialogo($event)"
    >
      <div class="erp-periodo-modal__caja">
        <header class="erp-periodo-modal__head">
          <div>
            <h2 id="erp-periodo-modal-titulo">Período de trabajo</h2>
            <p id="erp-periodo-modal-desc">
              Actual: <strong>{{ periodoActivo.etiqueta() }}</strong>
            </p>
          </div>
          <button type="button" class="erp-periodo-modal__icon-btn" aria-label="Cerrar" (click)="cerrar()">
            <lucide-icon [img]="closeIcon" aria-hidden="true"></lucide-icon>
          </button>
        </header>

        <div class="erp-periodo-modal__body">
          <div class="erp-periodo-modal__anio">
            <button
              type="button"
              class="erp-periodo-modal__icon-btn is-borde"
              aria-label="Año anterior"
              [disabled]="anioVista() <= anioMinimo()"
              (click)="moverAnio(-1)"
            >
              <lucide-icon [img]="prevIcon" aria-hidden="true"></lucide-icon>
            </button>
            <span class="erp-periodo-modal__anio-valor" aria-live="polite">{{ anioVista() }}</span>
            <button
              type="button"
              class="erp-periodo-modal__icon-btn is-borde"
              aria-label="Año siguiente"
              [disabled]="anioVista() >= anioMaximo()"
              (click)="moverAnio(1)"
            >
              <lucide-icon [img]="nextIcon" aria-hidden="true"></lucide-icon>
            </button>
          </div>

          <div class="erp-periodo-modal__grilla" role="group" [attr.aria-label]="'Meses de ' + anioVista()">
            @for (trimestre of trimestres; track trimestre.etiqueta; let t = $index) {
              <span class="erp-periodo-modal__trimestre" aria-hidden="true">{{ trimestre.etiqueta }}</span>
              @for (m of trimestre.meses; track m.value; let j = $index) {
                <button
                  type="button"
                  class="erp-periodo-modal__mes"
                  [class.is-seleccionado]="esSeleccionado(m.value)"
                  [class.is-hoy]="esMesDeHoy(m.value)"
                  [attr.data-mes-index]="t * 3 + j"
                  [attr.tabindex]="mesFoco() === t * 3 + j ? 0 : -1"
                  [attr.aria-pressed]="esSeleccionado(m.value)"
                  [attr.aria-current]="esMesDeHoy(m.value) ? 'date' : null"
                  [attr.aria-label]="m.label + ' ' + anioVista()"
                  (click)="seleccionar(m.value)"
                  (dblclick)="seleccionar(m.value); aplicar()"
                  (keydown)="onMesKeydown($event, t * 3 + j)"
                  (focus)="mesFoco.set(t * 3 + j)"
                >
                  {{ m.corto }}
                </button>
              }
            }
          </div>

          <div class="erp-periodo-modal__resumen" [class.is-cambio]="hayCambio()" role="status">
            <span class="erp-periodo-modal__resumen-label">{{ hayCambio() ? 'Nuevo período' : 'Sin cambios' }}</span>
            <strong>{{ etiquetaSeleccion() }}</strong>
            <span class="erp-periodo-modal__aviso">{{ avisoAlAplicar() }}</span>
          </div>
        </div>

        <footer class="erp-periodo-modal__pie">
          <button type="button" class="erp-periodo-modal__btn is-ghost" (click)="irAMesActual()">Mes actual</button>
          <span class="erp-periodo-modal__pie-der">
            <button type="button" class="erp-periodo-modal__btn is-secundario" (click)="cerrar()">Cancelar</button>
            <button
              type="button"
              class="erp-periodo-modal__btn is-primario"
              [disabled]="!hayCambio()"
              (click)="aplicar()"
            >
              Aplicar
            </button>
          </span>
        </footer>
      </div>
    </dialog>
  `,
  styles: [
    `
      .erp-periodo-modal {
        width: min(400px, calc(100vw - 32px));
        max-height: calc(100vh - 32px);
        margin: auto;
        border: 0;
        border-radius: 18px;
        background: #ffffff;
        padding: 0;
        color: #0f172a;
        font-family: var(--erp-font-sans, Inter, system-ui, sans-serif);
        box-shadow:
          0 24px 48px -12px rgba(15, 23, 42, 0.28),
          0 4px 12px rgba(15, 23, 42, 0.08);
      }

      .erp-periodo-modal[open] {
        animation: erp-periodo-modal-in 160ms ease-out;
      }

      .erp-periodo-modal::backdrop {
        background: rgba(15, 23, 42, 0.45);
      }

      /* Solo opacidad: el modal no se desplaza al aparecer. */
      @keyframes erp-periodo-modal-in {
        from {
          opacity: 0;
        }
      }

      .erp-periodo-modal__caja {
        display: grid;
      }

      .erp-periodo-modal__head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
        padding: 20px 20px 4px;
      }

      .erp-periodo-modal__head h2 {
        margin: 0;
        font-size: 17px;
        font-weight: 600;
      }

      .erp-periodo-modal__head p {
        margin: 4px 0 0;
        color: #64748b;
        font-size: 13px;
      }

      .erp-periodo-modal__head p strong {
        color: #0f172a;
        font-weight: 600;
      }

      .erp-periodo-modal__icon-btn {
        display: grid;
        width: 32px;
        height: 32px;
        flex: 0 0 32px;
        place-items: center;
        border: 1px solid transparent;
        border-radius: 9px;
        background: transparent;
        color: #475569;
        cursor: pointer;
      }

      .erp-periodo-modal__icon-btn.is-borde {
        border-color: #e2e8f0;
      }

      .erp-periodo-modal__icon-btn:hover:not(:disabled) {
        background: #f1f5f9;
        color: #0f172a;
      }

      .erp-periodo-modal__icon-btn:disabled {
        cursor: not-allowed;
        opacity: 0.35;
      }

      .erp-periodo-modal__icon-btn lucide-icon {
        display: inline-flex;
        width: 16px;
        height: 16px;
      }

      .erp-periodo-modal__body {
        display: grid;
        gap: 14px;
        padding: 14px 20px 18px;
      }

      .erp-periodo-modal__anio {
        display: flex;
        align-items: center;
        justify-content: space-between;
      }

      .erp-periodo-modal__anio-valor {
        font-size: 16px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
      }

      .erp-periodo-modal__grilla {
        display: grid;
        grid-template-columns: 26px repeat(3, 1fr);
        align-items: center;
        gap: 8px;
      }

      .erp-periodo-modal__trimestre {
        color: #94a3b8;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.04em;
      }

      .erp-periodo-modal__mes {
        position: relative;
        height: 44px;
        border: 1px solid #e2e8f0;
        border-radius: 12px;
        background: #ffffff;
        color: #334155;
        font: inherit;
        font-size: 14px;
        font-weight: 500;
        cursor: pointer;
        transition:
          background-color 100ms ease,
          border-color 100ms ease,
          color 100ms ease;
      }

      .erp-periodo-modal__mes:hover {
        border-color: #94a3b8;
        background: #f8fafc;
      }

      /* Mes de hoy: contorno y punto; distinto del seleccionado (relleno). */
      .erp-periodo-modal__mes.is-hoy {
        border-color: #94a3b8;
        color: #0c447c;
        font-weight: 600;
      }

      .erp-periodo-modal__mes.is-hoy::after {
        content: '';
        position: absolute;
        bottom: 6px;
        left: 50%;
        width: 4px;
        height: 4px;
        margin-left: -2px;
        border-radius: 999px;
        background: currentColor;
      }

      .erp-periodo-modal__mes.is-seleccionado {
        border-color: #0c447c;
        background: #0c447c;
        color: #ffffff;
        font-weight: 600;
      }

      .erp-periodo-modal__resumen {
        display: grid;
        gap: 2px;
        border-radius: 12px;
        background: #f8fafc;
        padding: 10px 12px;
      }

      .erp-periodo-modal__resumen.is-cambio {
        background: #f1f5f9;
      }

      .erp-periodo-modal__resumen-label {
        color: #64748b;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.04em;
        text-transform: uppercase;
      }

      .erp-periodo-modal__resumen strong {
        font-size: 15px;
        font-weight: 600;
      }

      .erp-periodo-modal__aviso {
        color: #475569;
        font-size: 12px;
        line-height: 1.4;
      }

      .erp-periodo-modal__pie {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        border-top: 1px solid #eef2f6;
        padding: 12px 20px 16px;
      }

      .erp-periodo-modal__pie-der {
        display: flex;
        gap: 8px;
      }

      .erp-periodo-modal__btn {
        height: 36px;
        border: 1px solid transparent;
        border-radius: 10px;
        padding: 0 14px;
        font: inherit;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
      }

      .erp-periodo-modal__btn.is-ghost {
        background: transparent;
        padding: 0 10px;
        color: #0c447c;
      }

      .erp-periodo-modal__btn.is-ghost:hover {
        background: #f1f5f9;
      }

      .erp-periodo-modal__btn.is-secundario {
        border-color: #e2e8f0;
        background: #ffffff;
        color: #334155;
      }

      .erp-periodo-modal__btn.is-secundario:hover {
        background: #f8fafc;
      }

      .erp-periodo-modal__btn.is-primario {
        border-color: #0c447c;
        background: #0c447c;
        color: #ffffff;
      }

      .erp-periodo-modal__btn.is-primario:hover:not(:disabled) {
        border-color: #0a3a69;
        background: #0a3a69;
      }

      .erp-periodo-modal__btn:disabled {
        cursor: not-allowed;
        opacity: 0.45;
      }

      .erp-periodo-modal__icon-btn:focus-visible,
      .erp-periodo-modal__mes:focus-visible,
      .erp-periodo-modal__btn:focus-visible {
        outline: 2px solid #0c447c;
        outline-offset: 2px;
      }

      @media (prefers-reduced-motion: reduce) {
        .erp-periodo-modal[open] {
          animation: none;
        }

        .erp-periodo-modal__mes {
          transition: none;
        }
      }
    `,
  ],
})
export class PeriodoTrabajoModalComponent implements AfterViewInit {
  readonly closeIcon = XIcon;
  readonly prevIcon = ChevronLeftIcon;
  readonly nextIcon = ChevronRightIcon;
  readonly trimestres = TRIMESTRES;

  /** Se emite al cerrar (aplicando o no). */
  readonly cerrado = output<void>();

  readonly periodoActivo = inject(PeriodoActivoService);
  private readonly presencia = inject(ShellPanelPresenciaService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  private readonly ymInicial = this.periodoActivo.periodoYm();

  /** Selección pendiente: no se aplica hasta "Aplicar". */
  readonly seleccionYm = signal(this.ymInicial);
  readonly anioVista = signal(Number(this.ymInicial.slice(0, 4)) || new Date().getFullYear());
  readonly mesFoco = signal(Math.max(0, Number(this.ymInicial.slice(5, 7)) - 1));

  readonly anioMinimo = computed(() =>
    Math.min(new Date().getFullYear() - ANIOS_ATRAS, Number(this.ymInicial.slice(0, 4))),
  );
  readonly anioMaximo = computed(() =>
    Math.max(new Date().getFullYear() + ANIOS_ADELANTE, Number(this.ymInicial.slice(0, 4))),
  );

  readonly hayCambio = computed(() => this.seleccionYm() !== this.periodoActivo.periodoYm());
  readonly etiquetaSeleccion = computed(() => etiquetaPeriodoDesdeYm(this.seleccionYm()));
  readonly avisoAlAplicar = computed(() =>
    this.hayCambio() ? AVISO_AL_APLICAR[this.presencia.usoPeriodo()] : 'Elija un mes y pulse Aplicar.',
  );

  ngAfterViewInit(): void {
    const dialogo = this.dialogo().nativeElement;
    if (typeof dialogo.showModal === 'function') {
      dialogo.showModal();
    } else {
      dialogo.setAttribute('open', '');
    }
    this.enfocarMes(this.mesFoco());
  }

  esSeleccionado(mes: string): boolean {
    return this.seleccionYm() === `${this.anioVista()}-${mes}`;
  }

  esMesDeHoy(mes: string): boolean {
    const hoy = new Date();
    return this.anioVista() === hoy.getFullYear() && Number(mes) === hoy.getMonth() + 1;
  }

  moverAnio(delta: number): void {
    const siguiente = this.anioVista() + delta;
    if (siguiente < this.anioMinimo() || siguiente > this.anioMaximo()) return;
    this.anioVista.set(siguiente);
  }

  seleccionar(mes: string): void {
    this.seleccionYm.set(`${this.anioVista()}-${mes}`);
  }

  irAMesActual(): void {
    const hoy = new Date();
    this.anioVista.set(hoy.getFullYear());
    this.seleccionar(String(hoy.getMonth() + 1).padStart(2, '0'));
    this.enfocarMes(hoy.getMonth());
  }

  aplicar(): void {
    if (this.hayCambio()) {
      this.periodoActivo.setPeriodoYm(this.seleccionYm());
    }
    this.cerrar();
  }

  cerrar(): void {
    const dialogo = this.dialogo().nativeElement;
    if (dialogo.open && typeof dialogo.close === 'function') {
      dialogo.close();
    } else {
      dialogo.removeAttribute('open');
    }
    this.cerrado.emit();
  }

  /** Escape nativo: cerramos nosotros para avisar al panel. */
  onCancelNativo(event: Event): void {
    event.preventDefault();
    this.cerrar();
  }

  /** Clic en el fondo (el `<dialog>` mismo, fuera de la caja) cierra. */
  onClickDialogo(event: MouseEvent): void {
    if (event.target === this.dialogo().nativeElement) {
      this.cerrar();
    }
  }

  /** Grilla 3×4: flechas, Inicio/Fin y RePág/AvPág para cambiar de año. */
  onMesKeydown(event: KeyboardEvent, indice: number): void {
    if (event.key === 'PageUp' || event.key === 'PageDown') {
      event.preventDefault();
      this.moverAnio(event.key === 'PageUp' ? -1 : 1);
      return;
    }
    const destinos: Record<string, number> = {
      ArrowRight: indice + 1,
      ArrowLeft: indice - 1,
      ArrowDown: indice + 3,
      ArrowUp: indice - 3,
      Home: 0,
      End: 11,
    };
    const destino = destinos[event.key];
    if (destino === undefined) return;
    event.preventDefault();
    this.enfocarMes(Math.min(11, Math.max(0, destino)));
  }

  private enfocarMes(indice: number): void {
    this.mesFoco.set(indice);
    setTimeout(() =>
      this.host.nativeElement.querySelector<HTMLButtonElement>(`[data-mes-index="${indice}"]`)?.focus(),
    );
  }
}
