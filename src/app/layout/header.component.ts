import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  HomeIcon,
  InfoIcon,
  LucideAngularModule,
  MenuIcon,
  PlayIcon,
  PanelRightCloseIcon,
  PanelRightOpenIcon,
} from 'lucide-angular';

import { SHELL_HEADER_HEIGHT_PX, SHELL_STRIP_PADDING_X_PX } from './shell-navigation.config';
import { ShellNavUiService } from './shell-nav-ui.service';
import { ShellPanelPresenciaService } from './shell-panel-presencia.service';
import { TooltipComponent } from '../shared/components/ui/tooltip/tooltip.component';
import { ShellPageContextService } from './shell-page-context.service';

/**
 * Barra superior del área central: breadcrumb, título de la página, acción
 * principal y botón del panel de contexto. Período y estado viven en
 * `ShellContextPanelComponent`; la sesión, en el sidebar.
 *
 * Al faltar espacio (según el ancho de la barra, no de la ventana) cede en este
 * orden: la miga que repite el título, el subtítulo y las migas lejanas, y al
 * final el texto de la acción principal.
 */
@Component({
  selector: 'app-header',
  standalone: true,
  imports: [RouterLink, LucideAngularModule, TooltipComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header
      class="erp-shell-header"
      [class.erp-shell-header--with-title]="!!pageTitle()"
      [style.height.px]="headerHeight"
    >
      <div class="erp-shell-header__inner" [class.erp-shell-header__inner--with-title]="!!pageTitle()">
        <div class="erp-shell-header__lead">
          <button
            type="button"
            class="erp-shell-header__menu-btn"
            aria-controls="erp-shell-nav"
            [attr.aria-expanded]="navUi.mobileNavOpen()"
            [attr.aria-label]="navUi.mobileNavOpen() ? 'Cerrar menú de navegación' : 'Abrir menú de navegación'"
            (click)="navUi.toggleNav()"
          >
            <lucide-icon [img]="menuIcon" aria-hidden="true"></lucide-icon>
          </button>
          <nav class="erp-shell-header__breadcrumb" aria-label="Ruta actual">
            <a routerLink="/" class="erp-shell-header__crumb-home" aria-label="Inicio">
              <lucide-icon [img]="homeIcon"></lucide-icon>
            </a>
            @for (crumb of breadcrumbs(); track crumb.label; let last = $last, i = $index) {
              <span
                class="erp-shell-header__crumb-item"
                [class.erp-shell-header__crumb-item--current]="last"
                [class.erp-shell-header__crumb-item--parent]="i === breadcrumbs().length - 2"
                [class.erp-shell-header__crumb-item--duplicate]="last && crumb.label === pageTitle()"
              >
                <span class="erp-shell-header__crumb-sep" aria-hidden="true">/</span>
                @if (!last && crumb.path) {
                  <a [routerLink]="crumb.path" class="erp-shell-header__crumb" [attr.title]="crumb.label">{{
                    crumb.label
                  }}</a>
                } @else {
                  <span
                    class="erp-shell-header__crumb"
                    [class.erp-shell-header__crumb--current]="last"
                    [attr.title]="crumb.label"
                    >{{ crumb.label }}</span
                  >
                }
              </span>
            }
          </nav>
        </div>

        @if (pageTitle(); as title) {
          <div class="erp-shell-header__title">
            <h1 [attr.title]="title">{{ title }}</h1>
            <!-- La descripción de la pantalla va en un ícono con tooltip, no como texto bajo el título. -->
            @if (pageSubtitle(); as textoAyuda) {
              <app-tooltip preferredPlacement="bottom" [text]="textoAyuda">
                <button
                  type="button"
                  class="erp-shell-header__info"
                  [attr.aria-label]="'Acerca de esta pantalla: ' + textoAyuda"
                >
                  <lucide-icon [img]="infoIcon" aria-hidden="true"></lucide-icon>
                </button>
              </app-tooltip>
            }
          </div>
        }

        <div class="erp-shell-header__actions">
          @if (primaryAction(); as action) {
            <app-tooltip
              class="erp-shell-header__cta-tip"
              preferredPlacement="bottom"
              [text]="action.tooltip ?? ''"
            >
              <button
                type="button"
                class="erp-shell-header__cta"
                [attr.data-testid]="action.actionId"
                [attr.title]="action.tooltip ? null : action.label"
                [attr.aria-busy]="action.loading ?? false"
                [disabled]="action.disabled || action.loading"
                (click)="onPrimaryAction()"
              >
                @if (action.loading) {
                  <span class="erp-shell-header__spinner" aria-hidden="true"></span>
                } @else {
                  <lucide-icon [img]="playIcon" aria-hidden="true"></lucide-icon>
                }
                <span class="erp-shell-header__cta-label">{{ action.label }}</span>
              </button>
            </app-tooltip>
          }
          @if (panel.tienePanel()) {
            <app-tooltip preferredPlacement="bottom" [text]="tooltipPanel()">
              <button
                type="button"
                class="erp-shell-header__panel-btn"
                aria-controls="erp-shell-panel"
                [attr.aria-expanded]="navUi.contextPanelOpen()"
                [attr.aria-label]="navUi.contextPanelOpen() ? 'Ocultar panel de contexto' : 'Mostrar panel de contexto'"
                (click)="navUi.toggleContextPanel()"
              >
                <lucide-icon
                  [img]="navUi.contextPanelOpen() ? panelCloseIcon : panelOpenIcon"
                  aria-hidden="true"
                ></lucide-icon>
              </button>
            </app-tooltip>
          }
        </div>
      </div>
    </header>
  `,
  styles: [
    `
      .erp-shell-header {
        position: fixed;
        top: 0;
        left: var(--erp-shell-nav-width, 248px);
        right: 0;
        z-index: 10;
        box-sizing: border-box;
        container-type: inline-size;
        border-bottom: 1px solid #e2e8f0;
        background: #ffffff;
        transition: left 160ms ease;
      }

      .erp-shell-header__inner {
        display: flex;
        height: 100%;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 0 ${SHELL_STRIP_PADDING_X_PX}px 0 ${SHELL_STRIP_PADDING_X_PX + 8}px;
      }

      .erp-shell-header__inner--with-title {
        display: grid;
        /* Lados iguales (título centrado); el título ocupa solo lo que necesita. */
        grid-template-columns: minmax(0, 1fr) fit-content(50%) minmax(0, 1fr);
        align-items: center;
        gap: 10px 14px;
      }

      .erp-shell-header__lead {
        display: flex;
        min-width: 0;
        flex: 1 1 auto;
        align-items: center;
        gap: 10px;
      }

      .erp-shell-header__menu-btn,
      .erp-shell-header__panel-btn {
        display: inline-flex;
        flex: 0 0 auto;
        width: 32px;
        height: 32px;
        align-items: center;
        justify-content: center;
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        background: #ffffff;
        color: #334155;
        padding: 0;
        cursor: pointer;
      }

      .erp-shell-header__menu-btn {
        display: none;
      }

      .erp-shell-header__menu-btn:hover,
      .erp-shell-header__panel-btn:hover {
        border-color: #cbd5e1;
        background: #f8fafc;
        color: #0f172a;
      }

      .erp-shell-header__menu-btn lucide-icon,
      .erp-shell-header__panel-btn lucide-icon {
        width: 16px;
        height: 16px;
      }

      .erp-shell-header__breadcrumb {
        display: flex;
        min-width: 0;
        flex: 1 1 auto;
        align-items: center;
        gap: 6px;
        overflow: hidden;
      }

      .erp-shell-header__inner--with-title .erp-shell-header__lead {
        justify-self: start;
        min-width: 0;
        max-width: 100%;
        overflow: hidden;
      }

      /* El título centrado ya nombra la pantalla: no se repite en la ruta. */
      .erp-shell-header__crumb-item.erp-shell-header__crumb-item--duplicate {
        display: none;
      }

      .erp-shell-header__title {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        max-width: 100%;
        justify-self: center;
        text-align: center;
      }

      .erp-shell-header__info {
        display: inline-flex;
        flex: 0 0 auto;
        align-items: center;
        justify-content: center;
        width: 20px;
        height: 20px;
        border: 0;
        border-radius: 999px;
        background: transparent;
        padding: 0;
        color: #64748b;
        cursor: help;
      }

      .erp-shell-header__info:hover {
        background: #f1f5f9;
        color: #0f172a;
      }

      .erp-shell-header__info:focus-visible {
        outline: 2px solid var(--erp-primary, #1f4e8c);
        outline-offset: 1px;
      }

      .erp-shell-header__info lucide-icon {
        width: 14px;
        height: 14px;
      }

      .erp-shell-header__title h1 {
        margin: 0;
        overflow: hidden;
        color: #0f172a;
        font-size: 13px;
        font-weight: 600;
        line-height: 1.2;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .erp-shell-header__crumb-home {
        display: inline-flex;
        flex: 0 0 auto;
        color: #94a3b8;
        text-decoration: none;
      }

      .erp-shell-header__crumb-home lucide-icon {
        width: 14px;
        height: 14px;
      }

      /* Los niveles superiores se recortan antes que la ubicación actual. */
      .erp-shell-header__crumb-item {
        display: inline-flex;
        min-width: 0;
        flex: 0 4 auto;
        align-items: center;
        gap: 6px;
      }

      .erp-shell-header__crumb-item--current {
        flex-shrink: 1;
      }

      .erp-shell-header__crumb-sep {
        color: #cbd5e1;
        font-size: 13px;
      }

      .erp-shell-header__crumb {
        overflow: hidden;
        color: #64748b;
        font-size: 13px;
        line-height: 1.2;
        text-decoration: none;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .erp-shell-header__crumb:hover {
        color: #0f172a;
      }

      .erp-shell-header__crumb--current {
        color: #0f172a;
        font-weight: 500;
        pointer-events: none;
      }

      .erp-shell-header__actions {
        display: flex;
        min-width: 0;
        max-width: 100%;
        flex: 0 0 auto;
        align-items: center;
        justify-content: flex-end;
        gap: 8px;
      }

      .erp-shell-header__inner--with-title .erp-shell-header__actions {
        justify-self: end;
      }

      .erp-shell-header__cta-tip {
        min-width: 0;
      }

      .erp-shell-header__cta {
        display: inline-flex;
        min-width: 0;
        max-width: 220px;
        height: 32px;
        box-sizing: border-box;
        position: relative;
        align-items: center;
        justify-content: center;
        gap: 6px;
        border: 1px solid #0c447c;
        border-radius: 8px;
        background: #0c447c;
        padding: 0 12px;
        color: #ffffff;
        font-size: 13px;
        font-weight: 600;
        white-space: nowrap;
        cursor: pointer;
        transition:
          background-color 150ms ease,
          border-color 150ms ease;
      }

      .erp-shell-header__cta:hover:not(:disabled) {
        border-color: #0a3a69;
        background: #0a3a69;
      }

      /* Sin eventos propios: así el tooltip con el motivo aparece también deshabilitado. */
      .erp-shell-header__cta:disabled {
        opacity: 0.55;
        pointer-events: none;
      }

      .erp-shell-header__cta lucide-icon {
        display: inline-flex;
        flex: 0 0 auto;
        width: 13px;
        height: 13px;
      }

      .erp-shell-header__cta-label {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .erp-shell-header__spinner {
        width: 12px;
        height: 12px;
        flex: 0 0 12px;
        box-sizing: border-box;
        border: 1.5px solid rgba(255, 255, 255, 0.45);
        border-top-color: #ffffff;
        border-radius: 999px;
        animation: erp-shell-header-spin 0.7s linear infinite;
      }

      @keyframes erp-shell-header-spin {
        to {
          transform: rotate(1turn);
        }
      }

      .erp-shell-header__cta:focus-visible,
      .erp-shell-header__menu-btn:focus-visible,
      .erp-shell-header__panel-btn:focus-visible {
        outline: 2px solid #0c447c;
        outline-offset: 2px;
      }

      @media (max-width: 1024px) {
        .erp-shell-header {
          left: 0 !important;
        }

        .erp-shell-header__menu-btn {
          display: inline-flex;
        }
      }

      /* Compacto: el título pasa junto a las migas y deja de repetirse en ellas. */
      @container (max-width: 960px) {
        .erp-shell-header__inner--with-title {
          grid-template-columns: fit-content(40%) minmax(0, 1fr) auto;
        }

        .erp-shell-header__inner--with-title .erp-shell-header__title {
          justify-self: start;
          text-align: left;
        }

      }

      /* Angosto: de la ruta quedan el nivel padre y la ubicación actual. */
      @container (max-width: 720px) {
        .erp-shell-header__crumb-item:not(.erp-shell-header__crumb-item--parent, .erp-shell-header__crumb-item--current) {
          display: none;
        }

        .erp-shell-header__inner--with-title .erp-shell-header__crumb-home {
          display: none;
        }

        .erp-shell-header__inner .erp-shell-header__cta {
          max-width: 160px;
        }
      }

      /* Mínimo (móvil): título y acciones; la acción principal queda como ícono. */
      @container (max-width: 520px) {
        .erp-shell-header__inner--with-title {
          grid-template-columns: auto minmax(0, 1fr) auto;
          gap: 8px;
        }

        .erp-shell-header__inner--with-title .erp-shell-header__breadcrumb {
          display: none;
        }

        .erp-shell-header__inner .erp-shell-header__cta {
          width: 32px;
          padding: 0;
        }

        /* Oculto a la vista, pero sigue siendo el nombre accesible del botón. */
        .erp-shell-header__cta-label {
          position: absolute;
          width: 1px;
          height: 1px;
          overflow: hidden;
          clip-path: inset(50%);
          white-space: nowrap;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .erp-shell-header,
        .erp-shell-header__cta {
          transition: none;
        }
      }
    `,
  ],
})
export class HeaderComponent {
  readonly homeIcon = HomeIcon;
  readonly infoIcon = InfoIcon;
  readonly menuIcon = MenuIcon;
  readonly playIcon = PlayIcon;
  readonly panelOpenIcon = PanelRightOpenIcon;
  readonly panelCloseIcon = PanelRightCloseIcon;
  readonly headerHeight = SHELL_HEADER_HEIGHT_PX;

  readonly shellContext = inject(ShellPageContextService);
  readonly navUi = inject(ShellNavUiService);
  readonly panel = inject(ShellPanelPresenciaService);

  /** Explica qué hace el botón y qué hay en el panel de esta pantalla. */
  readonly tooltipPanel = computed(() => {
    const contenido: string[] = [];
    if (this.panel.muestraPeriodo()) contenido.push('el período de trabajo');
    if (this.panel.tieneEstado()) contenido.push('el estado de esta pantalla');
    const que = contenido.join(' y ');
    return this.navUi.contextPanelOpen()
      ? `Ocultar el panel derecho. Ahí está ${que}.`
      : `Mostrar el panel derecho con ${que}.`;
  });

  readonly breadcrumbs = this.shellContext.breadcrumbs;
  readonly pageTitle = this.shellContext.pageTitle;
  readonly pageSubtitle = this.shellContext.pageSubtitle;
  readonly primaryAction = this.shellContext.primaryAction;

  onPrimaryAction(): void {
    this.shellContext.invokePrimaryAction();
  }
}
