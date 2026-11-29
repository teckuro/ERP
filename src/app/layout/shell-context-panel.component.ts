import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  CalendarIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  LucideAngularModule,
  PlayIcon,
  XIcon,
} from 'lucide-angular';

import { PeriodoActivoService } from '../core/services/periodo-activo.service';
import { FieldHelpTipComponent } from '../shared/components/ui/field-help-tip.component';
import { SHELL_CONTEXT_PANEL_WIDTH_PX, SHELL_HEADER_HEIGHT_PX } from './shell-navigation.config';
import { ShellNavUiService } from './shell-nav-ui.service';
import { ShellPageContextService, type ShellStatusChipTone } from './shell-page-context.service';
import { ShellPanelPresenciaService } from './shell-panel-presencia.service';
import { AYUDA_PERIODO_TRABAJO, TEXTO_USO_PERIODO } from './shell-periodo-uso.config';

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

/** Rango navegable del selector de año (relativo al año en curso). */
const ANIOS_ATRAS = 10;
const ANIOS_ADELANTE = 3;

/**
 * Panel de contexto derecho del shell: período de trabajo, estado de la
 * pantalla y acción principal (publicados vía `ShellPageContextService`).
 * Fijo en pantallas anchas; drawer por debajo del breakpoint.
 */
@Component({
  selector: 'app-shell-context-panel',
  standalone: true,
  imports: [LucideAngularModule, FieldHelpTipComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (presencia.tienePanel()) {
    <aside
      id="erp-shell-panel"
      class="erp-shell-panel"
      [class.erp-shell-panel--visible]="navUi.contextPanelVisible()"
      [class.erp-shell-panel--drawer-open]="navUi.contextDrawerOpen()"
      aria-label="Panel de contexto"
    >
      <div class="erp-shell-panel__card">
        <div class="erp-shell-panel__head">
          <h2 class="erp-shell-panel__title">Contexto</h2>
          <button
            type="button"
            class="erp-shell-panel__close"
            aria-label="Ocultar panel de contexto"
            title="Ocultar panel"
            (click)="navUi.toggleContextPanel()"
          >
            <lucide-icon [img]="closeIcon" aria-hidden="true"></lucide-icon>
          </button>
        </div>

        @if (presencia.muestraPeriodo()) {
        <section class="erp-shell-periodo" aria-labelledby="erp-shell-panel-periodo">
          <div class="erp-shell-periodo__head">
            <p id="erp-shell-panel-periodo" class="erp-shell-panel__label">Período de trabajo</p>
            <app-field-help-tip
              [text]="ayudaPeriodo"
              ariaLabel="¿Qué es el período de trabajo?"
              preferredPlacement="bottom"
            />
          </div>

          <button
            type="button"
            class="erp-shell-periodo__actual"
            aria-controls="erp-shell-periodo-picker"
            [attr.aria-expanded]="editando()"
            [attr.aria-label]="'Cambiar período de trabajo. Actual: ' + periodoActivo.etiqueta()"
            (click)="alternarEdicion()"
          >
            <span class="erp-shell-periodo__icon" aria-hidden="true">
              <lucide-icon [img]="calendarIcon"></lucide-icon>
            </span>
            <span class="erp-shell-periodo__valor">
              <strong>{{ nombreMes() }}</strong>
              <span>{{ anioPeriodo() }}</span>
            </span>
            <span class="erp-shell-periodo__cambiar" aria-hidden="true">
              {{ editando() ? 'Listo' : 'Cambiar' }}
              <lucide-icon [img]="chevronDownIcon"></lucide-icon>
            </span>
          </button>

          @if (editando()) {
            <div id="erp-shell-periodo-picker" class="erp-shell-periodo__picker">
              <div class="erp-shell-periodo__anio">
                <button
                  type="button"
                  aria-label="Año anterior"
                  [disabled]="anioVista() <= anioMinimo()"
                  (click)="moverAnio(-1)"
                >
                  <lucide-icon [img]="prevIcon" aria-hidden="true"></lucide-icon>
                </button>
                <span aria-live="polite">{{ anioVista() }}</span>
                <button
                  type="button"
                  aria-label="Año siguiente"
                  [disabled]="anioVista() >= anioMaximo()"
                  (click)="moverAnio(1)"
                >
                  <lucide-icon [img]="nextIcon" aria-hidden="true"></lucide-icon>
                </button>
              </div>
              <div class="erp-shell-periodo__meses" role="group" [attr.aria-label]="'Meses de ' + anioVista()">
                @for (m of monthOptions; track m.value) {
                  <button
                    type="button"
                    class="erp-shell-periodo__mes"
                    [class.is-actual]="esPeriodoActual(m.value)"
                    [attr.aria-pressed]="esPeriodoActual(m.value)"
                    [attr.aria-label]="m.label + ' ' + anioVista()"
                    (click)="elegirMes(m.value)"
                  >
                    {{ m.corto }}
                  </button>
                }
              </div>
            </div>
          }

          <div [class]="'erp-shell-periodo__uso erp-shell-periodo__uso--' + usoPeriodo()" role="status">
            <span class="erp-shell-periodo__dot" aria-hidden="true"></span>
            <span>
              <strong>{{ textoUso().etiqueta }}</strong>
              <span>{{ textoUso().detalle }}</span>
            </span>
          </div>
        </section>
        }

        @if (statusChip() || primaryAction()) {
          <section class="erp-shell-panel__block" aria-label="Estado y acción de la pantalla">
            @if (statusChip(); as chip) {
              <span class="erp-shell-panel__chip" [class]="chipClass(chip.tone)">
                <lucide-icon [img]="clockIcon" aria-hidden="true"></lucide-icon>
                <span>{{ chip.label }}</span>
              </span>
            }
            @if (primaryAction(); as action) {
              <button
                type="button"
                class="erp-shell-panel__cta"
                [attr.data-testid]="action.actionId"
                [attr.title]="action.tooltip ?? null"
                [attr.aria-label]="action.tooltip ?? null"
                [attr.aria-busy]="action.loading"
                [disabled]="action.disabled || action.loading"
                (click)="onPrimaryAction()"
              >
                @if (action.loading) {
                  <span class="erp-shell-panel__spinner" aria-hidden="true"></span>
                } @else {
                  <lucide-icon [img]="playIcon" aria-hidden="true"></lucide-icon>
                }
                <span>{{ action.label }}</span>
              </button>
              @if (action.disabled && action.tooltip) {
                <p class="erp-shell-panel__hint">{{ action.tooltip }}</p>
              }
            }
          </section>
        }

        <ng-content select="[erpPanelDerecho]"></ng-content>
      </div>
    </aside>
    }
  `,
  styles: [
    `
      .erp-shell-panel {
        position: fixed;
        top: ${SHELL_HEADER_HEIGHT_PX}px;
        right: 0;
        bottom: 0;
        z-index: 15;
        display: none;
        width: ${SHELL_CONTEXT_PANEL_WIDTH_PX}px;
        box-sizing: border-box;
        overflow-y: auto;
        padding: 14px 14px 14px 0;
        scrollbar-width: thin;
      }

      .erp-shell-panel__card {
        display: grid;
        gap: 16px;
        border: 1px solid #e2e8f0;
        border-radius: 16px;
        background: #ffffff;
        padding: 16px;
        box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
      }

      .erp-shell-panel__head {
        display: flex;
        align-items: center;
        justify-content: space-between;
      }

      .erp-shell-panel__title {
        margin: 0;
        color: #0f172a;
        font-size: 14px;
        font-weight: 600;
      }

      .erp-shell-panel__close {
        display: grid;
        width: 28px;
        height: 28px;
        place-items: center;
        border: 0;
        border-radius: 8px;
        background: transparent;
        color: #64748b;
        cursor: pointer;
      }

      .erp-shell-panel__close:hover {
        background: #f1f5f9;
        color: #0f172a;
      }

      .erp-shell-panel__close lucide-icon {
        display: inline-flex;
        width: 15px;
        height: 15px;
      }

      .erp-shell-panel__block {
        display: grid;
        gap: 8px;
      }

      .erp-shell-panel__label {
        display: flex;
        align-items: center;
        gap: 6px;
        margin: 0;
        color: #64748b;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.04em;
        text-transform: uppercase;
      }

      .erp-shell-panel__label lucide-icon {
        display: inline-flex;
        width: 13px;
        height: 13px;
      }

      .erp-shell-periodo {
        display: grid;
        gap: 8px;
      }

      .erp-shell-periodo__head {
        display: flex;
        align-items: center;
        gap: 4px;
      }

      .erp-shell-periodo__actual {
        display: flex;
        width: 100%;
        align-items: center;
        gap: 10px;
        border: 1px solid #e2e8f0;
        border-radius: 12px;
        background: #f8fafc;
        padding: 10px 12px;
        color: #0f172a;
        font: inherit;
        text-align: left;
        cursor: pointer;
        transition:
          border-color 120ms ease,
          background-color 120ms ease;
      }

      .erp-shell-periodo__actual:hover,
      .erp-shell-periodo__actual[aria-expanded='true'] {
        border-color: #b6ccf5;
        background: #f3f8fe;
      }

      .erp-shell-periodo__icon {
        display: grid;
        width: 34px;
        height: 34px;
        flex: 0 0 34px;
        place-items: center;
        border-radius: 10px;
        background: #e6f1fb;
        color: #0c447c;
      }

      .erp-shell-periodo__icon lucide-icon {
        display: inline-flex;
        width: 17px;
        height: 17px;
      }

      .erp-shell-periodo__valor {
        display: grid;
        min-width: 0;
        flex: 1 1 auto;
        line-height: 1.2;
      }

      .erp-shell-periodo__valor strong {
        font-size: 15px;
        font-weight: 600;
      }

      .erp-shell-periodo__valor span {
        color: #64748b;
        font-size: 12px;
      }

      .erp-shell-periodo__cambiar {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        color: #0c447c;
        font-size: 12px;
        font-weight: 600;
      }

      .erp-shell-periodo__cambiar lucide-icon {
        display: inline-flex;
        width: 14px;
        height: 14px;
        transition: transform 140ms ease;
      }

      .erp-shell-periodo__actual[aria-expanded='true'] .erp-shell-periodo__cambiar lucide-icon {
        transform: rotate(180deg);
      }

      .erp-shell-periodo__picker {
        display: grid;
        gap: 8px;
        border: 1px solid #e2e8f0;
        border-radius: 12px;
        padding: 10px;
      }

      .erp-shell-periodo__anio {
        display: flex;
        align-items: center;
        justify-content: space-between;
        color: #0f172a;
        font-size: 13px;
        font-weight: 600;
      }

      .erp-shell-periodo__anio button {
        display: grid;
        width: 28px;
        height: 28px;
        place-items: center;
        border: 0;
        border-radius: 8px;
        background: transparent;
        color: #334155;
        cursor: pointer;
      }

      .erp-shell-periodo__anio button:hover:not(:disabled) {
        background: #f1f5f9;
      }

      .erp-shell-periodo__anio button:disabled {
        cursor: not-allowed;
        opacity: 0.35;
      }

      .erp-shell-periodo__anio lucide-icon {
        display: inline-flex;
        width: 15px;
        height: 15px;
      }

      .erp-shell-periodo__meses {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 4px;
      }

      .erp-shell-periodo__mes {
        height: 32px;
        border: 1px solid transparent;
        border-radius: 8px;
        background: transparent;
        color: #334155;
        font: inherit;
        font-size: 12px;
        font-weight: 500;
        cursor: pointer;
      }

      .erp-shell-periodo__mes:hover {
        background: #f1f5f9;
      }

      .erp-shell-periodo__mes.is-actual {
        background: var(--erp-primary, #0c447c);
        color: #ffffff;
      }

      .erp-shell-periodo__uso {
        display: flex;
        align-items: flex-start;
        gap: 8px;
        border-radius: 10px;
        padding: 8px 10px;
        font-size: 11.5px;
        line-height: 1.4;
      }

      .erp-shell-periodo__uso > span:last-child {
        display: grid;
        gap: 1px;
      }

      .erp-shell-periodo__uso strong {
        font-size: 12px;
        font-weight: 600;
      }

      .erp-shell-periodo__dot {
        width: 7px;
        height: 7px;
        flex: 0 0 7px;
        margin-top: 5px;
        border-radius: 999px;
        background: currentColor;
      }

      .erp-shell-periodo__uso--aplica {
        background: #ecfdf5;
        color: #065f46;
      }

      .erp-shell-periodo__uso--inicial {
        background: #fff8e1;
        color: #6b4f05;
      }

      .erp-shell-periodo__uso--no-aplica {
        background: #f1f5f9;
        color: #475569;
      }

      .erp-shell-periodo__actual:focus-visible,
      .erp-shell-periodo__mes:focus-visible,
      .erp-shell-periodo__anio button:focus-visible {
        outline: 2px solid #0c447c;
        outline-offset: 2px;
      }

      .erp-shell-panel__hint {
        margin: 0;
        color: #64748b;
        font-size: 11.5px;
        line-height: 1.4;
      }

      .erp-shell-panel__chip {
        display: inline-flex;
        width: max-content;
        max-width: 100%;
        align-items: center;
        gap: 5px;
        border-radius: 999px;
        padding: 4px 10px;
        font-size: 12px;
        font-weight: 500;
        line-height: 1.2;
      }

      .erp-shell-panel__chip lucide-icon {
        display: inline-flex;
        width: 13px;
        height: 13px;
      }

      .erp-shell-panel__chip--warning {
        border: 0.5px solid #ef9f27;
        background: #faeeda;
        color: #633806;
      }

      .erp-shell-panel__chip--success {
        border: 0.5px solid #86efac;
        background: #ecfdf5;
        color: #065f46;
      }

      .erp-shell-panel__chip--danger {
        border: 0.5px solid #fecaca;
        background: #fef2f2;
        color: #991b1b;
      }

      .erp-shell-panel__chip--neutral {
        border: 0.5px solid #e2e8f0;
        background: #f8fafc;
        color: #64748b;
      }

      .erp-shell-panel__cta {
        display: inline-flex;
        width: 100%;
        height: 40px;
        align-items: center;
        justify-content: center;
        gap: 6px;
        border: 0.5px solid var(--erp-primary);
        border-radius: 10px;
        background: var(--erp-primary);
        padding: 0 12px;
        color: #ffffff;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        transition:
          background-color 150ms ease,
          border-color 150ms ease,
          transform 80ms ease;
      }

      .erp-shell-panel__cta:hover:not(:disabled) {
        border-color: var(--erp-primary-hover);
        background: var(--erp-primary-hover);
      }

      .erp-shell-panel__cta:active:not(:disabled) {
        transform: scale(0.98);
      }

      .erp-shell-panel__cta:disabled {
        cursor: not-allowed;
        opacity: 0.55;
      }

      .erp-shell-panel__cta lucide-icon {
        display: inline-flex;
        width: 13px;
        height: 13px;
      }

      .erp-shell-panel__spinner {
        width: 12px;
        height: 12px;
        border: 1.5px solid rgba(255, 255, 255, 0.45);
        border-top-color: #ffffff;
        border-radius: 999px;
        animation: erp-shell-panel-spin 0.7s linear infinite;
      }

      @keyframes erp-shell-panel-spin {
        to {
          transform: rotate(1turn);
        }
      }


      .erp-shell-panel__close:focus-visible,
      .erp-shell-panel__cta:focus-visible {
        outline: 2px solid #0c447c;
        outline-offset: 2px;
      }

      @media (min-width: 1280px) {
        .erp-shell-panel--visible {
          display: block;
        }
      }

      @media (max-width: 1279.98px) {
        .erp-shell-panel--drawer-open {
          z-index: 40;
          display: block;
          top: 0;
          padding: 12px;
          background: rgba(246, 247, 244, 0.98);
          box-shadow: -2px 0 12px rgba(15, 23, 42, 0.12);
        }
      }

      @media (max-width: 420px) {
        .erp-shell-panel--drawer-open {
          width: 100%;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .erp-shell-panel__cta,
        .erp-shell-periodo__actual,
        .erp-shell-periodo__cambiar lucide-icon {
          transition: none;
        }
      }
    `,
  ],
})
export class ShellContextPanelComponent {
  readonly calendarIcon = CalendarIcon;
  readonly chevronDownIcon = ChevronDownIcon;
  readonly prevIcon = ChevronLeftIcon;
  readonly nextIcon = ChevronRightIcon;
  readonly clockIcon = ClockIcon;
  readonly playIcon = PlayIcon;
  readonly closeIcon = XIcon;
  readonly ayudaPeriodo = AYUDA_PERIODO_TRABAJO;

  readonly navUi = inject(ShellNavUiService);
  readonly periodoActivo = inject(PeriodoActivoService);
  private readonly shellContext = inject(ShellPageContextService);
  readonly presencia = inject(ShellPanelPresenciaService);

  readonly statusChip = this.shellContext.statusChip;
  readonly primaryAction = this.shellContext.primaryAction;
  readonly monthOptions = MESES;

  /** ¿La pantalla actual usa el período? (ver `shell-periodo-uso.config.ts`). */
  readonly usoPeriodo = this.presencia.usoPeriodo;
  readonly textoUso = computed(() => TEXTO_USO_PERIODO[this.usoPeriodo()]);

  readonly anioPeriodo = computed(() => {
    const year = this.periodoActivo.periodoYm().slice(0, 4);
    return /^\d{4}$/.test(year) ? year : String(new Date().getFullYear());
  });

  readonly mesPeriodo = computed(() => {
    const month = this.periodoActivo.periodoYm().slice(5, 7).padStart(2, '0');
    return /^(0[1-9]|1[0-2])$/.test(month) ? month : String(new Date().getMonth() + 1).padStart(2, '0');
  });

  readonly nombreMes = computed(
    () => MESES.find((m) => m.value === this.mesPeriodo())?.label ?? this.mesPeriodo(),
  );

  /** Selector abierto y año que se está mirando (puede diferir del activo). */
  readonly editando = signal(false);
  readonly anioVista = signal(new Date().getFullYear());

  readonly anioMinimo = computed(() =>
    Math.min(new Date().getFullYear() - ANIOS_ATRAS, Number(this.anioPeriodo())),
  );
  readonly anioMaximo = computed(() =>
    Math.max(new Date().getFullYear() + ANIOS_ADELANTE, Number(this.anioPeriodo())),
  );

  chipClass(tone: ShellStatusChipTone): string {
    return `erp-shell-panel__chip erp-shell-panel__chip--${tone}`;
  }

  alternarEdicion(): void {
    if (!this.editando()) {
      this.anioVista.set(Number(this.anioPeriodo()));
    }
    this.editando.update((abierto) => !abierto);
  }

  moverAnio(delta: number): void {
    const siguiente = this.anioVista() + delta;
    if (siguiente < this.anioMinimo() || siguiente > this.anioMaximo()) return;
    this.anioVista.set(siguiente);
  }

  esPeriodoActual(mes: string): boolean {
    return String(this.anioVista()) === this.anioPeriodo() && mes === this.mesPeriodo();
  }

  elegirMes(mes: string): void {
    this.periodoActivo.setPeriodoYm(`${this.anioVista()}-${mes}`);
    this.editando.set(false);
  }

  onPrimaryAction(): void {
    this.shellContext.invokePrimaryAction();
  }
}
