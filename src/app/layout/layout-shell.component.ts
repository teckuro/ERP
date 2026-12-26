import { Component, computed, HostListener, inject, signal } from '@angular/core';
import { NavigationEnd, NavigationStart, Router, RouterOutlet } from '@angular/router';
import { ErpPermisosRemuneracionesService } from '../core/auth/erp-permisos-remuneraciones.service';
import { getEtiquetaAmbiente } from '../config/runtime-config';
import { FranjaMesComponent } from '../features/proceso-mes/components/franja-mes/franja-mes.component';
import { etapaDeRuta } from '../features/proceso-mes/rules/etapa-ruta.rules';
import { ShellAvisoFranjaComponent } from './shell-aviso-franja.component';
import { SidebarComponent } from './sidebar.component';
import { HeaderComponent } from './header.component';
import { ShellPageContextService } from './shell-page-context.service';
import { ShellNavUiService } from './shell-nav-ui.service';
import {
  SHELL_HEADER_HEIGHT_PX,
  SHELL_NAV_COLLAPSED_WIDTH_PX,
  SHELL_NAV_WIDTH_PX,
} from './shell-navigation.config';

@Component({
  selector: 'app-layout-shell',
  standalone: true,
  imports: [RouterOutlet, SidebarComponent, HeaderComponent, ShellAvisoFranjaComponent, FranjaMesComponent],
  template: `
    <div
      class="erp-shell-layout"
      [class.erp-shell-layout--nav-collapsed]="navUi.navCollapsed()"
    >
      <app-sidebar></app-sidebar>
      @if (navUi.mobileNavOpen()) {
        <button
          type="button"
          class="erp-shell-nav-backdrop"
          aria-label="Cerrar menú de navegación"
          (click)="navUi.closeNav()"
        ></button>
      }
      <app-header></app-header>
      <main class="erp-shell-main" aria-label="Contenido operativo">
        @if (ambiente === 'prod-local') {
          <p class="erp-ambiente erp-ambiente--prod" role="alert" data-testid="ambiente-prod-local">
            <strong>PRODUCCIÓN</strong>
            <span>Está trabajando contra la base real desde su equipo. Todo lo que guarde es definitivo.</span>
          </p>
        }
        @if (errorPermisos()) {
          <p class="erp-modo-consulta" role="alert">
            <strong>Permisos no disponibles</strong>
            <span>No se pudo consultar su perfil de acceso. Recargue la página para intentarlo de nuevo.</span>
          </p>
        }
        @if (etapaMes(); as etapa) {
          @defer (on immediate) {
            <app-franja-mes [etapa]="etapa"></app-franja-mes>
          } @placeholder {
            <div class="erp-shell-hueco-mes"></div>
          }
        }
        <!-- El aviso llega después que la pantalla: va debajo para no mover la franja del mes. -->
        <app-shell-aviso-franja></app-shell-aviso-franja>
        <div class="app-outlet-scroll erp-shell-scroll">
          <router-outlet></router-outlet>
        </div>
      </main>
    </div>
  `,
  styles: [
    `
      .erp-shell-layout {
        --erp-shell-nav-width: ${SHELL_NAV_WIDTH_PX}px;
        --erp-shell-header-height: ${SHELL_HEADER_HEIGHT_PX}px;
        min-height: 100vh;
        min-height: 100dvh;
        height: 100vh;
        /* En celular 100vh incluye la barra del navegador: la página corría y tapaba la franja. */
        height: 100dvh;
        overflow: hidden;
        background: #f4f6f9;
        color: #172033;
      }

      .erp-shell-layout--nav-collapsed {
        --erp-shell-nav-width: ${SHELL_NAV_COLLAPSED_WIDTH_PX}px;
      }

      .erp-shell-main {
        margin-left: var(--erp-shell-nav-width);
        height: 100vh;
        height: 100dvh;
        overflow: hidden;
        padding-top: ${SHELL_HEADER_HEIGHT_PX}px;
        display: flex;
        flex-direction: column;
      }

      .erp-ambiente {
        flex: 0 0 auto;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.25rem 0.6rem;
        margin: 0;
        padding: 0.2rem 28px;
        font-size: 0.8125rem;
        line-height: 1.4;
      }

      .erp-ambiente strong {
        font-weight: 700;
        letter-spacing: 0.06em;
      }

      .erp-ambiente--prod {
        background: #f8ecea;
        border-bottom: 1px solid #e0bcb8;
        color: #7f1d1d;
      }

      .erp-modo-consulta {
        flex: 0 0 auto;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.25rem 0.6rem;
        margin: 0;
        padding: 0.45rem 28px;
        background: #fff8e1;
        border-bottom: 1px solid #e6d8b8;
        color: #5b4708;
        font-size: 0.8125rem;
        line-height: 1.4;
      }

      .erp-modo-consulta strong {
        font-weight: 600;
      }

      /* Reserva el alto de la franja del mes mientras se descarga. */
      .erp-shell-hueco-mes {
        flex: none;
        height: 59px;
        box-sizing: border-box;
        border-bottom: 1px solid #d5dbe3;
        background: #ffffff;
      }

      .erp-shell-scroll {
        display: flex;
        flex-direction: column;
        flex: 1 1 auto;
        width: 100%;
        min-height: 0;
        overflow-y: auto;
        overflow-x: hidden;
        scrollbar-color: #c3ccd8 #eef1f5;
        scrollbar-width: thin;
      }

      .erp-shell-scroll > :not(router-outlet) {
        display: flex;
        flex-direction: column;
        flex: 1 1 auto;
        width: 100%;
        min-width: 0;
        min-height: 0;
        align-self: stretch;
      }

      .erp-shell-nav-backdrop {
        display: none;
      }

      /* Estrecho: el menú queda como franja de íconos y el contenido empieza después. */
      @media (max-width: 1024px) {
        .erp-shell-layout {
          --erp-shell-nav-width: ${SHELL_NAV_COLLAPSED_WIDTH_PX}px;
        }

        .erp-shell-main {
          padding-top: ${SHELL_HEADER_HEIGHT_PX}px;
        }

        .erp-shell-scroll {
          padding: 0;
        }

        .erp-shell-nav-backdrop {
          display: block;
          position: fixed;
          inset: 0;
          z-index: 35;
          border: 0;
          margin: 0;
          padding: 0;
          background: rgba(15, 23, 42, 0.35);
          cursor: pointer;
        }
      }

      /* Móvil: el menú no reserva espacio; se abre desde la cabecera. */
      @media (max-width: 767px) {
        .erp-shell-layout {
          --erp-shell-nav-width: 0px;
        }

        .erp-ambiente,
        .erp-modo-consulta {
          padding-inline: 16px;
        }

        .erp-shell-hueco-mes {
          height: 45px;
        }
      }
    `,
  ],
})
export class LayoutShellComponent {
  private readonly router = inject(Router);
  private readonly shellContext = inject(ShellPageContextService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  readonly navUi = inject(ShellNavUiService);

  readonly errorPermisos = this.permisos.errorCarga;

  /** Solo PRODUCCIÓN usada desde localhost va en franja; la base de pruebas, en la cabecera. */
  readonly ambiente = getEtiquetaAmbiente();

  private readonly rutaActual = signal(this.router.url.split(/[?#]/)[0]);
  /** Etapa del proceso del mes; `null` en las pantallas que no llevan la franja. */
  readonly etapaMes = computed(() => etapaDeRuta(this.rutaActual()));

  constructor() {
    void this.permisos.asegurarPermisosPerfil();

    this.shellContext.applyRouteFallback(this.router.url);

    this.router.events.subscribe((event) => {
      if (event instanceof NavigationStart) {
        this.shellContext.beginNavigationTransition();
      } else if (event instanceof NavigationEnd) {
        this.navUi.closeNav();
        // Un cambio de query (p. ej. un filtro) no suelta la cabecera; cambiar de pantalla, sí.
        const ruta = event.urlAfterRedirects.split(/[?#]/)[0];
        const mismaPantalla = ruta === this.rutaActual();
        this.rutaActual.set(ruta);
        this.shellContext.resolveNavigationTransition(event.urlAfterRedirects, mismaPantalla);
      }
    });
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    // Con un modal abierto, Escape cierra solo el modal.
    if (document.querySelector('dialog[open]')) {
      return;
    }
    if (this.navUi.mobileNavOpen()) {
      this.navUi.closeNav();
    }
  }
}
