import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {
  CalendarIcon,
  ClockIcon,
  LucideAngularModule,
  XIcon,
} from 'lucide-angular';

import { PeriodoActivoService } from '../core/services/periodo-activo.service';
import { FieldHelpTipComponent } from '../shared/components/ui/field-help-tip.component';
import { PeriodoTrabajoModalComponent } from './periodo-trabajo-modal.component';
import { SHELL_CONTEXT_PANEL_WIDTH_PX, SHELL_HEADER_HEIGHT_PX } from './shell-navigation.config';
import { enfocarBotonPanel } from './shell-panel-foco.util';
import { ShellNavUiService } from './shell-nav-ui.service';
import { ShellPageContextService, type ShellStatusChipTone } from './shell-page-context.service';
import { ShellPanelPresenciaService } from './shell-panel-presencia.service';
import { AYUDA_PERIODO_TRABAJO, TEXTO_USO_PERIODO } from './shell-periodo-uso.config';

const NOMBRES_MES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

/**
 * Panel de contexto derecho del shell: período de trabajo y estado de la
 * pantalla (vía `ShellPageContextService`). La acción principal va en el encabezado.
 * Flota sobre el contenido sin moverlo; por debajo del breakpoint ocupa todo el alto.
 */
@Component({
  selector: 'app-shell-context-panel',
  standalone: true,
  imports: [LucideAngularModule, FieldHelpTipComponent, PeriodoTrabajoModalComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (presencia.tienePanel()) {
    <aside
      id="erp-shell-panel"
      class="erp-shell-panel"
      [class.erp-shell-panel--open]="navUi.contextPanelOpen()"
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
            (click)="cerrar()"
          >
            <lucide-icon [img]="closeIcon" aria-hidden="true"></lucide-icon>
          </button>
        </div>

        @if (presencia.muestraPeriodo()) {
        <!-- Una sola caja: etiqueta montada en el borde superior (fieldset/legend). -->
        <fieldset class="erp-shell-periodo">
          <legend class="erp-shell-periodo__legend">
            <span>Período de trabajo</span>
            <app-field-help-tip
              [text]="ayudaPeriodo"
              ariaLabel="¿Qué es el período de trabajo?"
              preferredPlacement="bottom"
            />
          </legend>

          <button
            #trigger
            type="button"
            class="erp-shell-periodo__actual"
            aria-haspopup="dialog"
            [attr.aria-expanded]="editando()"
            [attr.aria-label]="'Cambiar período de trabajo. Actual: ' + periodoActivo.etiqueta()"
            (click)="editando.set(true)"
          >
            <span class="erp-shell-periodo__valor">
              <strong>{{ nombreMes() }}</strong>
              <span>{{ anioPeriodo() }}</span>
            </span>
            <span class="erp-shell-periodo__cambiar" aria-hidden="true">
              <lucide-icon [img]="calendarIcon"></lucide-icon>
              Cambiar
            </span>
          </button>

          @if (editando()) {
            <app-periodo-trabajo-modal (cerrado)="onModalCerrado()" />
          }

          <div [class]="'erp-shell-periodo__uso erp-shell-periodo__uso--' + usoPeriodo()" role="status">
            <span class="erp-shell-periodo__dot" aria-hidden="true"></span>
            <span>
              <strong>{{ textoUso().etiqueta }}</strong>
              <span>{{ textoUso().detalle }}</span>
            </span>
          </div>
        </fieldset>
        }

        @if (statusChip() || motivoBloqueo()) {
          <section class="erp-shell-panel__block" aria-label="Estado de la pantalla">
            @if (statusChip(); as chip) {
              <span class="erp-shell-panel__chip" [class]="chipClass(chip.tone)">
                <lucide-icon [img]="clockIcon" aria-hidden="true"></lucide-icon>
                <span>{{ chip.label }}</span>
              </span>
            }
            @if (motivoBloqueo(); as motivo) {
              <p class="erp-shell-panel__hint">{{ motivo }}</p>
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
        z-index: 40;
        display: none;
        width: ${SHELL_CONTEXT_PANEL_WIDTH_PX}px;
        max-height: calc(100vh - ${SHELL_HEADER_HEIGHT_PX}px);
        box-sizing: border-box;
        overflow-y: auto;
        padding: 14px;
        /* El margen alrededor de la tarjeta no bloquea clics en el contenido. */
        pointer-events: none;
        scrollbar-width: thin;
      }

      .erp-shell-panel__card {
        display: grid;
        gap: 16px;
        border: 1px solid #e2e8f0;
        border-radius: 16px;
        background: #ffffff;
        padding: 16px;
        box-shadow: 0 8px 24px rgba(15, 23, 42, 0.14);
        pointer-events: auto;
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

      /* Caja única del período: el legend queda montado sobre el borde. */
      .erp-shell-periodo {
        display: grid;
        gap: 0;
        min-width: 0;
        margin: 6px 0 0;
        border: 1px solid #dbe2ea;
        border-radius: 12px;
        padding: 4px 6px 6px;
      }

      .erp-shell-periodo__legend {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        margin-left: 8px;
        padding: 0 6px;
        color: #64748b;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.04em;
        line-height: 1;
        text-transform: uppercase;
      }

      .erp-shell-periodo__actual {
        display: flex;
        width: 100%;
        align-items: center;
        gap: 10px;
        border: 0;
        border-radius: 8px;
        background: transparent;
        padding: 8px;
        color: #0f172a;
        font: inherit;
        text-align: left;
        cursor: pointer;
        transition: background-color 120ms ease;
      }

      .erp-shell-periodo__actual:hover,
      .erp-shell-periodo__actual[aria-expanded='true'] {
        background: #f8fafc;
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

      /* Acción con ícono de calendario (sin chevron: abre un modal, no un menú). */
      .erp-shell-periodo__cambiar {
        display: inline-flex;
        flex: 0 0 auto;
        align-items: center;
        gap: 6px;
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        background: #ffffff;
        padding: 6px 10px;
        color: #0c447c;
        font-size: 12px;
        font-weight: 600;
      }

      .erp-shell-periodo__cambiar lucide-icon {
        display: inline-flex;
        width: 14px;
        height: 14px;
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
      }

      /* Dentro de la misma caja, separado por una línea; solo el punto lleva color. */
      .erp-shell-periodo__uso {
        margin: 4px 2px 0;
        border-top: 1px solid #eef2f6;
        border-radius: 0;
        padding: 8px 6px 2px;
        color: #475569;
      }

      .erp-shell-periodo__uso strong {
        color: #1e293b;
      }

      .erp-shell-periodo__uso--aplica .erp-shell-periodo__dot {
        background: #3f7d5c;
      }

      .erp-shell-periodo__uso--inicial .erp-shell-periodo__dot {
        background: #a07a2c;
      }

      .erp-shell-periodo__uso--no-aplica .erp-shell-periodo__dot {
        background: #94a3b8;
      }

      .erp-shell-periodo__actual:focus-visible {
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
        border: 0.5px solid #b7cfbf;
        background: #f1f6f2;
        color: #065f46;
      }

      .erp-shell-panel__chip--danger {
        border: 0.5px solid #e7cfcc;
        background: #faf1f0;
        color: #991b1b;
      }

      .erp-shell-panel__chip--neutral {
        border: 0.5px solid #e2e8f0;
        background: #f8fafc;
        color: #64748b;
      }

      .erp-shell-panel__close:focus-visible {
        outline: 2px solid #0c447c;
        outline-offset: 2px;
      }

      .erp-shell-panel--open {
        display: block;
      }

      @media (max-width: 1279.98px) {
        .erp-shell-panel--open {
          top: 0;
          bottom: 0;
          max-height: none;
          padding: 12px;
          pointer-events: auto;
          background: rgba(246, 247, 244, 0.98);
          box-shadow: -2px 0 12px rgba(15, 23, 42, 0.12);
        }
      }

      @media (max-width: 420px) {
        .erp-shell-panel--open {
          width: 100%;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .erp-shell-periodo__actual {
          transition: none;
        }
      }
    `,
  ],
})
export class ShellContextPanelComponent {
  readonly calendarIcon = CalendarIcon;
  readonly clockIcon = ClockIcon;
  readonly closeIcon = XIcon;
  readonly ayudaPeriodo = AYUDA_PERIODO_TRABAJO;

  readonly navUi = inject(ShellNavUiService);
  readonly periodoActivo = inject(PeriodoActivoService);
  private readonly shellContext = inject(ShellPageContextService);
  readonly presencia = inject(ShellPanelPresenciaService);

  readonly statusChip = this.shellContext.statusChip;

  /** Por qué está bloqueada la acción principal del encabezado. */
  readonly motivoBloqueo = computed(() => {
    const accion = this.shellContext.primaryAction();
    return accion?.disabled ? (accion.tooltip ?? null) : null;
  });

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

  readonly nombreMes = computed(() => NOMBRES_MES[Number(this.mesPeriodo()) - 1] ?? this.mesPeriodo());

  /** Modal de período abierto. */
  readonly editando = signal(false);
  private readonly trigger = viewChild<ElementRef<HTMLButtonElement>>('trigger');

  chipClass(tone: ShellStatusChipTone): string {
    return `erp-shell-panel__chip erp-shell-panel__chip--${tone}`;
  }

  /** Al cerrar el modal el foco vuelve a la tarjeta que lo abrió. */
  onModalCerrado(): void {
    this.editando.set(false);
    this.trigger()?.nativeElement.focus();
  }

  cerrar(): void {
    this.navUi.closeContextPanel();
    enfocarBotonPanel();
  }
}
