import { Component, computed, HostListener, inject, signal } from '@angular/core';
import { NavigationCancel, NavigationEnd, NavigationError, NavigationStart, Router, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { ErpPermisosRemuneracionesService } from '../core/auth/erp-permisos-remuneraciones.service';
import { getEtiquetaAmbiente } from '../config/runtime-config';
import { PreguntasEmpresaContainer } from '../features/empresa-uso/containers/preguntas-empresa-container/preguntas-empresa-container';
import { AvisoCambiosSinGuardarComponent } from './aviso-cambios-sin-guardar.component';
import { avisoVencimientoDemo } from './cuenta-usuario.rules';
import { ShellAvisoFranjaComponent } from './shell-aviso-franja.component';
import { SidebarComponent } from './sidebar.component';
import { AvisoBreveComponent } from '../shared/components/ui/feedback/aviso-breve/aviso-breve.component';
import { CambiarContrasenaComponent } from './cambiar-contrasena.component';
import { SesionVencidaComponent } from './sesion-vencida.component';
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
  imports: [
    AvisoCambiosSinGuardarComponent,
    RouterOutlet,
    SidebarComponent,
    HeaderComponent,
    ShellAvisoFranjaComponent,
    SesionVencidaComponent,
    CambiarContrasenaComponent,
    AvisoBreveComponent,
    PreguntasEmpresaContainer,
  ],
  template: `
    <div
      class="erp-shell-layout"
      [class.erp-shell-layout--nav-collapsed]="navUi.navCollapsed()"
    >
      <app-sidebar (cambiarContrasena)="abrirCambioContrasena()"></app-sidebar>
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
        <!-- Aparte del arranque: trae los formularios, que la carga inicial no necesita. -->
        @defer (on idle) {
          <app-sesion-vencida (aviso)="avisoBreve.set($event)" />
        }
        @if (ambiente === 'prod-local') {
          <p class="erp-ambiente erp-ambiente--prod" role="alert" data-testid="ambiente-prod-local">
            <strong>PRODUCCIÓN</strong>
            <span>Está trabajando contra la base real desde su equipo. Todo lo que guarde es definitivo.</span>
          </p>
        }
        @if (avisoDemo(); as texto) {
          <p class="erp-modo-consulta" data-testid="aviso-demo">
            <strong>Demo</strong>
            <span>{{ texto }}</span>
          </p>
        }
        @if (errorPermisos()) {
          <p class="erp-modo-consulta" role="alert">
            <strong>Permisos no disponibles</strong>
            <span>No se pudo consultar su perfil de acceso. Recargue la página para intentarlo de nuevo.</span>
          </p>
        }
        <app-shell-aviso-franja></app-shell-aviso-franja>
        <div class="app-outlet-scroll erp-shell-scroll">
          <router-outlet></router-outlet>
        </div>
      </main>
    </div>
    @defer (when cambiandoContrasena()) {
      @if (cambiandoContrasena()) {
        <app-cambiar-contrasena
          (cerrar)="cerrarCambioContrasena()"
          (guardada)="cerrarCambioContrasena($event)"
        />
      }
    } @error {
      <app-aviso-breve texto="No se pudo abrir el panel. Recargue la página." />
    }
    <!-- Aparte del arranque: pregunta qué usa la empresa la primera vez (USO-01). -->
    @defer (on idle) {
      <app-preguntas-empresa-container />
    }
    <app-aviso-breve [texto]="avisoBreve()" (cerrar)="avisoBreve.set('')" />
    <app-aviso-cambios-sin-guardar />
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
        background: var(--erp-fondo-suave);
        color: var(--erp-tinta);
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
        font-size: var(--erp-letra-12);
        line-height: 1.4;
      }

      .erp-ambiente strong {
        font-weight: 700;
        letter-spacing: 0.06em;
      }

      .erp-ambiente--prod {
        background: var(--erp-error-fondo);
        border-bottom: 1px solid var(--erp-error-linea);
        color: var(--erp-error-texto);
      }

      .erp-modo-consulta {
        flex: 0 0 auto;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.25rem 0.6rem;
        margin: 0;
        padding: 0.45rem 28px;
        background: var(--erp-aviso-fondo);
        border-bottom: 1px solid var(--erp-aviso-linea);
        color: var(--erp-aviso-texto);
        font-size: var(--erp-letra-12);
        line-height: 1.4;
      }

      .erp-modo-consulta strong {
        font-weight: 600;
      }

      .erp-shell-scroll {
        display: flex;
        flex-direction: column;
        flex: 1 1 auto;
        width: 100%;
        min-height: 0;
        overflow-y: auto;
        overflow-x: hidden;
        scrollbar-color: var(--erp-linea-fuerte) var(--erp-fondo-2);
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
          background: rgba(13, 40, 46, 0.35);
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

  private readonly auth = inject(AuthService);
  /** Días que quedan, solo en la demo de un cliente. Se recalcula al renovar la sesión. */
  readonly avisoDemo = computed(() =>
    avisoVencimientoDemo(this.auth.currentUser()?.app_metadata?.['demo_vence'], new Date()),
  );

  readonly cambiandoContrasena = signal(false);
  readonly avisoBreve = signal('');

  private readonly rutaActual = signal(this.router.url.split(/[?#]/)[0]);

  constructor() {
    void this.permisos.asegurarPermisosPerfil();

    this.shellContext.applyRouteFallback(this.router.url);

    this.router.events.subscribe((event) => {
      if (event instanceof NavigationStart) {
        this.shellContext.beginNavigationTransition();
      } else if (event instanceof NavigationCancel || event instanceof NavigationError) {
        // Prefirió seguir editando, o la pantalla no abrió: en celular el menú tapaba el formulario.
        this.navUi.closeNav();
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

  abrirCambioContrasena(): void {
    this.navUi.closeNav();
    this.cambiandoContrasena.set(true);
  }

  cerrarCambioContrasena(aviso = ''): void {
    this.cambiandoContrasena.set(false);
    this.avisoBreve.set(aviso);
    // En celular el menú quedó cerrado: el foco va al botón que lo abre.
    setTimeout(() => {
      if (document.activeElement !== document.body) return;
      document.querySelector<HTMLElement>('[aria-controls="erp-shell-nav"].erp-shell-header__menu')?.focus();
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
