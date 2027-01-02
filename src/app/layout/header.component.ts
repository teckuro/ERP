import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  InfoIcon,
  LucideAngularModule,
  MenuIcon,
  PlayIcon,
  XIcon,
} from 'lucide-angular';

import { getEtiquetaAmbiente } from '../config/runtime-config';
import { iconoDeAccion } from '../shared/components/ui/primitives/icono-accion/icono-accion.rules';
import { ErpPermisosRemuneracionesService } from '../core/auth/erp-permisos-remuneraciones.service';
import { entornoCabecera } from './entorno-cabecera.rules';
import { SHELL_HEADER_HEIGHT_PX } from './shell-navigation.config';
import { ShellAvisoBotonComponent } from './shell-aviso-boton.component';
import { ShellNavUiService } from './shell-nav-ui.service';
import { TooltipComponent } from '../shared/components/ui/tooltip/tooltip.component';
import { construirRutaCabecera, indiceNivelParaVolver } from './ruta-cabecera.rules';
import { ShellPageContextService } from './shell-page-context.service';

/**
 * Barra superior del área central: ruta con el título como último nivel, acción
 * principal, campana de avisos e íconos de la pantalla. El mes, si la pantalla
 * depende de él, es el último nivel de la ruta; la sesión va en el sidebar.
 *
 * Al faltar espacio (según el ancho de la barra, no de la ventana) cede en este
 * orden: las migas lejanas y al final el texto de la acción principal. El nivel
 * anterior con enlace queda siempre visible, porque es la forma de volver.
 */
@Component({
  selector: 'app-header',
  standalone: true,
  imports: [RouterLink, LucideAngularModule, ShellAvisoBotonComponent, TooltipComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header
      class="erp-shell-header"
      [class.erp-shell-header--franja]="accionesEnFranja()"
      [style.height.px]="headerHeight"
    >
      <div class="erp-shell-header__inner">
        <div class="erp-shell-header__lead">
          <button
            type="button"
            class="erp-shell-header__menu"
            aria-controls="erp-shell-nav"
            [attr.aria-expanded]="navUi.mobileNavOpen()"
            aria-label="Abrir menú"
            title="Abrir menú"
            (click)="navUi.openNav()"
          >
            <lucide-icon [img]="menuIcon" aria-hidden="true"></lucide-icon>
          </button>
          <nav class="erp-shell-header__breadcrumb" aria-label="Ruta actual">
            @for (crumb of ruta().anteriores; track $index) {
              <span
                class="erp-shell-header__crumb-item"
                [class.erp-shell-header__crumb-item--parent]="$index === nivelParaVolver()"
                [class.erp-shell-header__crumb-item--pantalla]="!!mes() && $last"
              >
                <span class="erp-shell-header__crumb-sep" aria-hidden="true">/</span>
                @if (crumb.path) {
                  <a [routerLink]="crumb.path" class="erp-shell-header__crumb" [attr.title]="crumb.label">{{
                    crumb.label
                  }}</a>
                } @else {
                  <span class="erp-shell-header__crumb" [attr.title]="crumb.label">{{ crumb.label }}</span>
                }
              </span>
            }
            @if (ruta().actual; as actual) {
              <span class="erp-shell-header__crumb-item erp-shell-header__crumb-item--current">
                <span class="erp-shell-header__crumb-sep" aria-hidden="true">/</span>
                @if (mes(); as m) {
                  <button
                    type="button"
                    class="erp-shell-header__mes"
                    title="Mes anterior"
                    aria-label="Mes anterior"
                    data-testid="mes-anterior"
                    [disabled]="!m.anterior"
                    (click)="m.anterior?.()"
                  >
                    <lucide-icon [img]="anteriorIcon" aria-hidden="true"></lucide-icon>
                  </button>
                }
                <h1 class="erp-shell-header__title" aria-current="page" [attr.title]="actual">
                  @if (mes()) {
                    <span class="erp-shell-header__solo-movil">{{ pantallaDelMes() }}</span>
                    <span class="erp-shell-header__solo-escritorio">{{ actual }}</span>
                  } @else {
                    {{ actual }}
                  }
                </h1>
                @if (mes(); as m) {
                  <button
                    type="button"
                    class="erp-shell-header__mes"
                    title="Mes siguiente"
                    aria-label="Mes siguiente"
                    data-testid="mes-siguiente"
                    [disabled]="!m.siguiente"
                    (click)="m.siguiente?.()"
                  >
                    <lucide-icon [img]="siguienteIcon" aria-hidden="true"></lucide-icon>
                  </button>
                }
              </span>
            }
          </nav>
          @if (nota(); as textoNota) {
            <span class="erp-shell-header__nota" role="status">{{ textoNota }}</span>
          }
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

        <div class="erp-shell-header__actions">
          @if (entorno(); as e) {
            <span class="erp-shell-header__entorno" data-testid="cabecera-entorno" [title]="e.ayuda">
              <span class="erp-shell-header__entorno-largo">{{ e.texto }}</span>
              <span class="erp-shell-header__entorno-corto" aria-hidden="true">{{ e.corto }}</span>
            </span>
          }
          @if (vistas().length) {
            <div class="erp-shell-header__vistas" role="group" aria-label="Ver como">
              @for (vista of vistas(); track vista.id) {
                <button
                  type="button"
                  [title]="vista.label"
                  [attr.aria-label]="vista.label"
                  [attr.aria-pressed]="vista.activa"
                  [attr.data-testid]="'vista-' + vista.id"
                  (click)="vista.elegir()"
                >
                  <lucide-icon [img]="vista.icono" aria-hidden="true"></lucide-icon>
                  <span>{{ vista.label }}</span>
                </button>
              }
            </div>
          }
          @for (icono of iconos(); track icono.id) {
            <button
              type="button"
              class="erp-shell-header__panel-btn erp-shell-header__icono"
              [title]="icono.label"
              [attr.aria-label]="icono.label"
              [attr.data-testid]="'cabecera-' + icono.id"
              (click)="icono.ejecutar()"
            >
              <lucide-icon [img]="icono.icono" aria-hidden="true"></lucide-icon>
            </button>
          }
          <app-shell-aviso-boton></app-shell-aviso-boton>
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
                  <lucide-icon [img]="iconoDeAccion(action.label) ?? playIcon" aria-hidden="true"></lucide-icon>
                }
                <span class="erp-shell-header__cta-label">{{ action.label }}</span>
              </button>
            </app-tooltip>
          }
          @if (cerrar(); as cierre) {
            <button
              type="button"
              class="erp-shell-header__panel-btn"
              data-testid="cabecera-cerrar"
              [attr.aria-label]="cierre.label"
              [title]="cierre.label"
              (click)="cierre.ejecutar()"
            >
              <lucide-icon [img]="cerrarIcon" aria-hidden="true"></lucide-icon>
            </button>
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
        border-bottom: 1px solid var(--erp-linea);
        background: #ffffff;
        transition: left 160ms ease;
      }

      /* Con el aviso abierto, su panel queda sobre la barra fija de las grillas. */
      .erp-shell-header:has(app-shell-aviso-boton.is-abierto) {
        z-index: 30;
      }

      .erp-shell-header__inner {
        display: flex;
        height: 100%;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 0 28px;
      }

      .erp-shell-header__lead {
        display: flex;
        min-width: 0;
        flex: 1 1 auto;
        align-items: center;
        gap: 6px;
      }

      .erp-shell-header__mes {
        display: grid;
        flex: 0 0 auto;
        width: 28px;
        height: 28px;
        place-items: center;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: var(--erp-tinta-2);
        padding: 0;
        cursor: pointer;
      }

      .erp-shell-header__mes lucide-icon {
        width: 16px;
        height: 16px;
      }

      .erp-shell-header__mes:hover:not(:disabled) {
        background: var(--erp-fondo-2);
        color: var(--erp-tinta);
      }

      .erp-shell-header__mes:disabled {
        opacity: 0.35;
        cursor: default;
      }

      .erp-shell-header__mes:focus-visible {
        outline: 2px solid var(--erp-primary);
        outline-offset: -2px;
      }

      .erp-shell-header__solo-movil {
        display: none;
      }

      /* En móvil el mes y los íconos van en la franja; el título es la pantalla. */
      @media (max-width: 767px) {
        .erp-shell-header__solo-movil {
          display: inline;
        }

        .erp-shell-header__mes,
        .erp-shell-header__solo-escritorio,
        .erp-shell-header__icono.erp-shell-header__panel-btn,
        .erp-shell-header__actions .erp-shell-header__vistas,
        .erp-shell-header--franja .erp-shell-header__cta-tip {
          display: none;
        }

        /* Con el mes en la franja, el título ya es la pantalla: su nivel no se repite. */
        .erp-shell-header .erp-shell-header__crumb-item--pantalla,
        .erp-shell-header__crumb-item--pantalla.erp-shell-header__crumb-item--parent
          + .erp-shell-header__crumb-item--current
          .erp-shell-header__crumb-sep {
          display: none;
        }

        /* El nombre de la nómina ya está en la franja: queda solo para lectores de pantalla. */
        .erp-shell-header--franja .erp-shell-header__crumb-item--current {
          position: absolute;
          width: 1px;
          height: 1px;
          overflow: hidden;
          clip-path: inset(50%);
        }
      }

      .erp-shell-header__panel-btn {
        display: inline-flex;
        flex: 0 0 auto;
        width: 36px;
        height: 36px;
        align-items: center;
        justify-content: center;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: var(--erp-tinta-3);
        padding: 0;
        cursor: pointer;
      }

      /* Con el dedo: crece el alto, no el ancho, que en tableta está justo. */
      @media (max-width: 1024px) {
        .erp-shell-header__panel-btn {
          height: 44px;
        }

        .erp-shell-header__mes {
          position: relative;
        }

        .erp-shell-header__mes::after {
          content: '';
          position: absolute;
          inset: -8px -2px;
        }
      }

      .erp-shell-header__vistas {
        display: flex;
        flex: none;
        border: 1px solid var(--erp-linea);
        border-radius: 6px;
        padding: 1px;
      }

      .erp-shell-header__vistas button {
        display: inline-flex;
        height: 32px;
        align-items: center;
        gap: 6px;
        border: 0;
        border-radius: 4px;
        background: transparent;
        padding: 0 10px;
        color: var(--erp-tinta-2);
        font: inherit;
        font-size: var(--erp-letra-14);
        font-weight: 500;
        cursor: pointer;
      }

      .erp-shell-header__vistas button:hover {
        background: var(--erp-fondo-2);
        color: var(--erp-tinta);
      }

      .erp-shell-header__vistas button[aria-pressed='true'] {
        background: var(--erp-elegido);
        color: var(--erp-primary-hover);
      }

      .erp-shell-header__vistas button:focus-visible {
        outline: 2px solid var(--erp-primary);
        outline-offset: 1px;
      }

      .erp-shell-header__vistas lucide-icon {
        display: inline-flex;
        width: 16px;
        height: 16px;
      }

      /* Sin espacio para el texto quedan los íconos, con su nombre al pasar el cursor. */
      @container (max-width: 1000px) {
        .erp-shell-header__vistas button {
          width: 40px;
          justify-content: center;
          padding: 0;
        }

        .erp-shell-header__vistas span {
          display: none;
        }
      }

      .erp-shell-header__panel-btn:hover {
        background: var(--erp-fondo-2);
        color: var(--erp-tinta);
      }

      .erp-shell-header__panel-btn lucide-icon {
        width: 17px;
        height: 17px;
      }

      /* Solo en móvil: ahí el menú no ocupa espacio y se abre con este botón. */
      .erp-shell-header__menu {
        display: none;
        flex: 0 0 auto;
        width: 44px;
        height: 44px;
        margin-left: -12px;
        padding: 0;
        place-items: center;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: var(--erp-tinta-3);
        cursor: pointer;
      }

      .erp-shell-header__menu:focus-visible {
        outline: 2px solid var(--erp-primary);
        outline-offset: -2px;
      }

      .erp-shell-header__menu lucide-icon {
        width: 20px;
        height: 20px;
      }

      @media (max-width: 767px) {
        .erp-shell-header__menu {
          display: grid;
        }

        .erp-shell-header .erp-shell-header__inner {
          padding: 0 16px;
        }
      }

      .erp-shell-header__breadcrumb {
        display: flex;
        min-width: 0;
        flex: 0 1 auto;
        align-items: center;
        gap: 6px;
        overflow: hidden;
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
        color: var(--erp-tinta-3);
        cursor: help;
      }

      .erp-shell-header__info:hover {
        background: var(--erp-fondo-suave);
        color: var(--erp-tinta);
      }

      .erp-shell-header__info:focus-visible {
        outline: 2px solid var(--erp-primary);
        outline-offset: 1px;
      }

      .erp-shell-header__info lucide-icon {
        width: 14px;
        height: 14px;
      }

      .erp-shell-header__title {
        min-width: 0;
        margin: 0;
        overflow: hidden;
        color: var(--erp-tinta);
        font-size: var(--erp-letra-16);
        font-weight: 600;
        line-height: 20px;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      /* Con mes, el nombre de la pantalla es el nivel anterior: manda él y el mes va más chico. */
      @media (min-width: 768px) {
        .erp-shell-header__crumb-item--pantalla .erp-shell-header__crumb {
          color: var(--erp-tinta);
          font-weight: 600;
        }

        .erp-shell-header__crumb-item--pantalla + .erp-shell-header__crumb-item--current {
          gap: 0;
          margin-left: 10px;
          border: 1px solid var(--erp-linea);
          border-radius: 6px;
          padding: 1px;
        }

        .erp-shell-header__crumb-item--pantalla
          + .erp-shell-header__crumb-item--current
          .erp-shell-header__crumb-sep {
          display: none;
        }

        .erp-shell-header__crumb-item--pantalla
          + .erp-shell-header__crumb-item--current
          .erp-shell-header__title {
          padding: 0 4px;
          font-size: var(--erp-letra-14);
          font-weight: 500;
          line-height: calc(20 / 14);
        }
      }

      @media (max-width: 767px) {
        .erp-shell-header__title {
          font-size: var(--erp-letra-16);
        }
      }

      .erp-shell-header__nota {
        flex: 0 0 auto;
        margin-left: 2px;
        color: var(--erp-tinta-2);
        font-size: var(--erp-letra-13);
        line-height: 16px;
        white-space: nowrap;
      }

      .erp-shell-header__entorno {
        flex: 0 0 auto;
        color: var(--erp-tinta-2);
        font-size: var(--erp-letra-13);
        line-height: 16px;
        white-space: nowrap;
      }

      .erp-shell-header__entorno-corto {
        display: none;
      }

      /* El primer nivel no lleva separador delante. */
      .erp-shell-header__crumb-item:first-child .erp-shell-header__crumb-sep {
        display: none;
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

      /* Toda la ruta va en el mismo tamaño y renglón: la pantalla se distingue por peso y color. */
      .erp-shell-header__crumb-sep {
        color: var(--erp-neutro);
        font-size: var(--erp-letra-16);
        line-height: 20px;
      }

      .erp-shell-header__crumb {
        overflow: hidden;
        color: var(--erp-tinta-3);
        font-size: var(--erp-letra-16);
        line-height: 20px;
        text-decoration: none;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      a.erp-shell-header__crumb:hover {
        color: var(--erp-tinta);
        text-decoration: underline;
        text-underline-offset: 3px;
      }

      .erp-shell-header__crumb:focus-visible {
        border-radius: 4px;
        outline: 2px solid var(--erp-primary);
        outline-offset: -2px;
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

      .erp-shell-header__cta-tip {
        min-width: 0;
      }

      .erp-shell-header__cta {
        display: inline-flex;
        min-width: 0;
        max-width: 220px;
        height: 36px;
        box-sizing: border-box;
        position: relative;
        align-items: center;
        justify-content: center;
        gap: 6px;
        border: 0;
        border-radius: 6px;
        background: var(--erp-primary);
        padding: 0 16px;
        color: #ffffff;
        font-size: var(--erp-letra-14);
        font-weight: 500;
        white-space: nowrap;
        cursor: pointer;
        transition:
          background-color 150ms ease,
          border-color 150ms ease;
      }

      .erp-shell-header__cta:hover:not(:disabled) {
        background: var(--erp-primary-hover);
      }

      /* Sin eventos propios: así el tooltip con el motivo aparece también deshabilitado. */
      .erp-shell-header__cta:disabled {
        opacity: 0.55;
        pointer-events: none;
      }

      .erp-shell-header__cta lucide-icon {
        display: inline-flex;
        flex: 0 0 auto;
        width: 16px;
        height: 16px;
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
      .erp-shell-header__panel-btn:focus-visible {
        outline: 2px solid var(--erp-primary);
        outline-offset: 2px;
      }

      /* Angosto: de la ruta quedan el nivel para volver y la ubicación actual. */
      @container (max-width: 720px) {
        /* Con el mes y las vistas al lado, el texto de la acción se cortaría. */
        .erp-shell-header__vistas ~ .erp-shell-header__cta-tip .erp-shell-header__cta {
          width: 44px;
          padding: 0;
        }

        .erp-shell-header__vistas ~ .erp-shell-header__cta-tip .erp-shell-header__cta-label {
          display: none;
        }

        .erp-shell-header__crumb-item:not(.erp-shell-header__crumb-item--parent, .erp-shell-header__crumb-item--current) {
          display: none;
        }

        .erp-shell-header__crumb-item--parent .erp-shell-header__crumb-sep {
          display: none;
        }

        .erp-shell-header__crumb-item--parent {
          min-width: 36px;
        }

        /* Con 14 px la ruta cabe entera junto al mes y los íconos. */
        .erp-shell-header__crumb-sep,
        .erp-shell-header__crumb,
        .erp-shell-header__title {
          font-size: var(--erp-letra-14);
        }

        /* Primero se recorta el nivel superior; la pantalla y el mes se leen completos (con menos, una fracción de px ya los corta). */
        .erp-shell-header__crumb-item--parent:not(.erp-shell-header__crumb-item--pantalla) {
          flex-shrink: 99999;
        }

        /* El entorno en su forma corta deja sitio al nombre de la pantalla y al mes. */
        .erp-shell-header__entorno-corto {
          display: inline;
        }

        .erp-shell-header__entorno-largo {
          position: absolute;
          width: 1px;
          height: 1px;
          overflow: hidden;
          clip-path: inset(50%);
        }

        .erp-shell-header__inner .erp-shell-header__cta {
          max-width: 160px;
        }
      }

      /* En tableta, el nombre de la pantalla sigue a la vista junto al mes. */
      @media (min-width: 768px) {
        .erp-shell-header .erp-shell-header__crumb-item.erp-shell-header__crumb-item--pantalla {
          display: inline-flex;
        }
      }

      /* Mínimo (móvil): título y acciones; la acción principal queda como ícono. */
      @container (max-width: 520px) {
        .erp-shell-header__inner {
          gap: 8px;
        }

        .erp-shell-header__inner .erp-shell-header__cta {
          width: 36px;
          padding: 0;
        }

        .erp-shell-header__entorno-corto {
          display: inline;
        }

        /* En móvil el avance va en la pantalla. El entorno queda en su forma corta. */
        .erp-shell-header__entorno-largo,
        .erp-shell-header__nota {
          position: absolute;
          width: 1px;
          height: 1px;
          overflow: hidden;
          clip-path: inset(50%);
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
  readonly menuIcon = MenuIcon;
  readonly anteriorIcon = ChevronLeftIcon;
  readonly siguienteIcon = ChevronRightIcon;
  readonly infoIcon = InfoIcon;
  readonly playIcon = PlayIcon;
  readonly iconoDeAccion = iconoDeAccion;
  readonly cerrarIcon = XIcon;
  readonly headerHeight = SHELL_HEADER_HEIGHT_PX;

  readonly shellContext = inject(ShellPageContextService);
  readonly navUi = inject(ShellNavUiService);
  private readonly permisos = inject(ErpPermisosRemuneracionesService);
  private readonly ambiente = getEtiquetaAmbiente();

  readonly entorno = computed(() =>
    entornoCabecera(this.ambiente, this.permisos.esSoloConsulta()),
  );

  readonly ruta = computed(() =>
    construirRutaCabecera(this.shellContext.breadcrumbs(), this.shellContext.pageTitle()),
  );
  readonly nivelParaVolver = computed(() => indiceNivelParaVolver(this.ruta().anteriores));
  /** Con el mes en la franja, en móvil el título es la pantalla («Liquidaciones»). */
  readonly pantallaDelMes = computed(() => this.ruta().anteriores.at(-1)?.label ?? '');
  readonly nota = this.shellContext.nota;
  readonly cerrar = this.shellContext.cerrar;
  readonly pageSubtitle = this.shellContext.pageSubtitle;
  readonly primaryAction = this.shellContext.primaryAction;
  readonly mes = this.shellContext.mes;
  readonly iconos = this.shellContext.iconos;
  readonly vistas = this.shellContext.vistas;
  readonly accionesEnFranja = this.shellContext.accionesEnFranja;

  onPrimaryAction(): void {
    this.shellContext.invokePrimaryAction();
  }
}
