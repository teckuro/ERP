import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import {
  ChevronLeftIcon,
  HomeIcon,
  LucideAngularModule,
  MenuIcon,
  PlayIcon,
  PanelRightCloseIcon,
  PanelRightOpenIcon,
} from 'lucide-angular';
import { filter, map } from 'rxjs';

import { SHELL_HEADER_HEIGHT_PX, SHELL_STRIP_PADDING_X_PX } from './shell-navigation.config';
import { ShellNavUiService } from './shell-nav-ui.service';
import { ShellPanelPresenciaService } from './shell-panel-presencia.service';
import { TooltipComponent } from '../shared/components/ui/tooltip/tooltip.component';
import { ShellPageContextService } from './shell-page-context.service';

/**
 * Barra superior del área central: Volver, breadcrumb, título de la página,
 * acción principal y botón del panel de contexto. Período y estado viven en
 * `ShellContextPanelComponent`; la sesión, en el sidebar.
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
          @if (mostrarVolver()) {
            <button type="button" class="erp-shell-header__back" (click)="volver()">
              <lucide-icon [img]="backIcon" aria-hidden="true"></lucide-icon>
              <span>Volver</span>
            </button>
          }
          <nav class="erp-shell-header__breadcrumb" aria-label="Ruta actual">
            <a routerLink="/" class="erp-shell-header__crumb-home" aria-label="Inicio">
              <lucide-icon [img]="homeIcon"></lucide-icon>
            </a>
            @for (crumb of breadcrumbs(); track crumb.label; let last = $last) {
              <span class="erp-shell-header__crumb-sep" aria-hidden="true">/</span>
              @if (!last && crumb.path) {
                <a [routerLink]="crumb.path" class="erp-shell-header__crumb">{{ crumb.label }}</a>
              } @else {
                <span class="erp-shell-header__crumb erp-shell-header__crumb--current">{{ crumb.label }}</span>
              }
            }
          </nav>
        </div>

        @if (pageTitle(); as title) {
          <div class="erp-shell-header__title">
            <h1>{{ title }}</h1>
            @if (pageSubtitle()) {
              <p>{{ pageSubtitle() }}</p>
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
        grid-template-columns: minmax(0, 1fr) minmax(0, 2fr) minmax(0, 1fr);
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

      .erp-shell-header__back {
        display: inline-flex;
        flex: 0 0 auto;
        align-items: center;
        gap: 4px;
        border: 0;
        border-radius: 8px;
        background: transparent;
        padding: 4px 8px 4px 4px;
        color: #0f172a;
        font: inherit;
        font-size: 13px;
        font-weight: 500;
        cursor: pointer;
      }

      .erp-shell-header__back:hover {
        background: #f1f5f9;
      }

      .erp-shell-header__back lucide-icon {
        display: inline-flex;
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
      }

      .erp-shell-header__title {
        min-width: 0;
        max-width: 100%;
        justify-self: center;
        text-align: center;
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

      .erp-shell-header__title p {
        margin: 1px 0 0;
        overflow: hidden;
        color: #64748b;
        font-size: 10.5px;
        line-height: 1.2;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .erp-shell-header__crumb-home {
        display: inline-flex;
        color: #94a3b8;
        text-decoration: none;
      }

      .erp-shell-header__crumb-home lucide-icon {
        width: 14px;
        height: 14px;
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

      /* Cabe en su columna (1/4 del ancho) junto al botón del panel: el título no se mueve. */
      .erp-shell-header__inner--with-title .erp-shell-header__cta {
        max-width: min(220px, calc(25cqw - 60px));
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

      .erp-shell-header__back:focus-visible,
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

      @media (max-width: 760px) {
        .erp-shell-header__back span,
        .erp-shell-header__title p {
          display: none;
        }

        .erp-shell-header__inner--with-title {
          grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr) auto;
        }

        .erp-shell-header__inner .erp-shell-header__cta {
          max-width: 130px;
          padding: 0 8px;
        }

        .erp-shell-header__inner--with-title .erp-shell-header__title {
          text-align: left;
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
  readonly menuIcon = MenuIcon;
  readonly backIcon = ChevronLeftIcon;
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
  private readonly router = inject(Router);
  private readonly location = inject(Location);

  readonly breadcrumbs = this.shellContext.breadcrumbs;
  readonly pageTitle = this.shellContext.pageTitle;
  readonly pageSubtitle = this.shellContext.pageSubtitle;
  readonly primaryAction = this.shellContext.primaryAction;

  private readonly urlActual = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  /** En el inicio no hay a dónde volver. */
  readonly mostrarVolver = computed(() => (this.urlActual().split(/[?#]/)[0] || '/') !== '/');

  onPrimaryAction(): void {
    this.shellContext.invokePrimaryAction();
  }

  /**
   * Vuelve a la pantalla anterior si se llegó navegando dentro del ERP; si se
   * entró directo (enlace, recarga), sube al breadcrumb padre o al inicio.
   */
  volver(): void {
    if (this.router.lastSuccessfulNavigation()?.previousNavigation) {
      this.location.back();
      return;
    }
    const padre = [...this.breadcrumbs()].slice(0, -1).reverse().find((crumb) => crumb.path);
    void this.router.navigateByUrl(padre?.path ?? '/');
  }
}
