import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  OnInit,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import {
  Building2Icon,
  ChevronDownIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  LogOutIcon,
  LucideAngularModule,
  SettingsIcon,
} from 'lucide-angular';
import { filter, map } from 'rxjs';

import { AuthService } from '../core/auth/auth.service';
import { ErpPermisosRemuneracionesService } from '../core/auth/erp-permisos-remuneraciones.service';
import { etiquetaRolRemuneraciones } from '../core/auth/erp-permisos-remuneraciones.rules';
import { EmpresaActivaService } from '../core/services/empresa-activa.service';
import { mesCortoDesdeYm, PeriodoActivoService } from '../core/services/periodo-activo.service';
import {
  SHELL_NAV_COLLAPSED_WIDTH_PX,
  SHELL_NAV_FOOTER_CONFIG,
  SHELL_NAV_SECTIONS,
  SHELL_HEADER_HEIGHT_PX,
  SHELL_NAV_WIDTH_PX,
  SHELL_STRIP_PADDING_X_PX,
  type ShellNavItem,
  type ShellNavSection,
} from './shell-navigation.config';
import { ShellNavUiService } from './shell-nav-ui.service';

/** ¿La URL actual (sin query ni fragmento) cae dentro de `item`? */
export function itemCoincideConUrl(item: ShellNavItem, url: string): boolean {
  const ruta = url.split(/[?#]/)[0] || '/';
  if (ruta === item.path) return true;
  if (item.exact || item.path === '/') return false;
  return ruta.startsWith(`${item.path}/`);
}

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive, LucideAngularModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <aside
      id="erp-shell-nav"
      class="erp-sidebar"
      [class.erp-sidebar--open]="navUi.mobileNavOpen()"
      [class.erp-sidebar--collapsed]="soloIconos()"
      [style.width.px]="navWidth()"
      aria-label="Navegación principal"
    >
      <div class="erp-sidebar__user" aria-label="Usuario conectado">
        <span class="erp-sidebar__user-avatar" aria-hidden="true">{{ inicialesUsuario() }}</span>
        <span class="erp-sidebar__user-copy">
          <span class="erp-sidebar__user-name">{{ nombreUsuario() }}</span>
          <span class="erp-sidebar__user-role">{{ rolUsuario() }}</span>
        </span>
        <button
          type="button"
          class="erp-sidebar__logout"
          aria-label="Salir"
          title="Cerrar sesión"
          [disabled]="cerrandoSesion()"
          [attr.aria-busy]="cerrandoSesion()"
          (click)="cerrarSesion()"
        >
          @if (cerrandoSesion()) {
            <span class="erp-sidebar__spinner" aria-hidden="true"></span>
          } @else {
            <lucide-icon [img]="logOutIcon" aria-hidden="true"></lucide-icon>
          }
        </button>
      </div>

      <button
        type="button"
        class="erp-sidebar__collapse"
        aria-controls="erp-shell-nav"
        [attr.aria-expanded]="!navUi.navCollapsed()"
        [attr.aria-label]="navUi.navCollapsed() ? 'Expandir menú lateral' : 'Colapsar menú lateral'"
        [attr.title]="navUi.navCollapsed() ? 'Expandir menú' : 'Colapsar menú'"
        (click)="navUi.toggleNavCollapsed()"
      >
        <lucide-icon
          [img]="navUi.navCollapsed() ? expandIcon : collapseIcon"
          aria-hidden="true"
        ></lucide-icon>
      </button>

      <div class="erp-sidebar__brand">
        <div class="erp-sidebar__brand-mark" aria-hidden="true">
          <lucide-icon [img]="buildingIcon"></lucide-icon>
        </div>
        <div class="erp-sidebar__brand-copy">
          <span class="erp-sidebar__brand-title">Empresa ERP</span>
          <span class="erp-sidebar__brand-sub">Remuneraciones</span>
        </div>
      </div>

      <nav class="erp-sidebar__nav">
        <ul class="erp-sidebar__sections">
          @for (section of menuSections(); track section.label; let i = $index) {
            <li class="erp-sidebar__section">
              @if (section.collapsible) {
                <button
                  type="button"
                  class="erp-sidebar__section-toggle"
                  [class.has-active]="contieneRutaActiva(section)"
                  [attr.aria-expanded]="isSectionOpen(section)"
                  [attr.aria-controls]="'erp-nav-grupo-' + i"
                  (click)="toggleSection(section)"
                >
                  @if (section.icon) {
                    <span class="erp-sidebar__icon" aria-hidden="true">
                      <lucide-icon [name]="section.icon"></lucide-icon>
                    </span>
                  }
                  <span class="erp-sidebar__item-label">{{ section.label }}</span>
                  <lucide-icon
                    [img]="chevronDownIcon"
                    class="erp-sidebar__section-chevron"
                    aria-hidden="true"
                  ></lucide-icon>
                </button>
              } @else {
                <p class="erp-sidebar__section-label">{{ section.label }}</p>
              }
              @if (isSectionOpen(section)) {
                <ul
                  class="erp-sidebar__items"
                  [class.erp-sidebar__items--nested]="section.collapsible"
                  [id]="'erp-nav-grupo-' + i"
                >
                  @for (item of section.items; track item.path) {
                    <li>
                      <a
                        [routerLink]="item.path"
                        routerLinkActive="is-active"
                        [routerLinkActiveOptions]="{ exact: item.exact ?? false }"
                        #rla="routerLinkActive"
                        class="erp-sidebar__link"
                        [attr.aria-current]="rla.isActive ? 'page' : null"
                        [attr.title]="soloIconos() ? item.label : null"
                      >
                        <span class="erp-sidebar__icon" aria-hidden="true">
                          <lucide-icon [name]="item.icon"></lucide-icon>
                        </span>
                        <span class="erp-sidebar__item-label">{{ item.label }}</span>
                        @if (badgeFor(item); as badge) {
                          <span class="erp-sidebar__badge">{{ badge }}</span>
                        }
                      </a>
                    </li>
                  }
                </ul>
              }
            </li>
          }
        </ul>
      </nav>

      @if (footerConfig.configuracionPath && mostrarFooterLink()) {
        <footer class="erp-sidebar__footer">
          <a
            [routerLink]="footerConfig.configuracionPath"
            class="erp-sidebar__footer-link"
            [attr.title]="soloIconos() ? footerConfig.configuracionLabel : null"
          >
            <lucide-icon [img]="settingsIcon"></lucide-icon>
            <span class="erp-sidebar__item-label">{{ footerConfig.configuracionLabel }}</span>
          </a>
        </footer>
      }
    </aside>
  `,
  styles: [
    `
      .erp-sidebar {
        position: fixed;
        top: 0;
        left: 0;
        z-index: 20;
        display: flex;
        height: 100vh;
        flex-direction: column;
        border-right: 1px solid #e2e8f0;
        background: #ffffff;
        color: #334155;
        font-family: var(--erp-font-sans, Inter, system-ui, sans-serif);
        transition: width 160ms ease;
      }

      .erp-sidebar__user {
        display: flex;
        height: ${SHELL_HEADER_HEIGHT_PX}px;
        flex: 0 0 ${SHELL_HEADER_HEIGHT_PX}px;
        align-items: center;
        gap: 10px;
        border-bottom: 1px solid #e2e8f0;
        padding: 0 10px 0 ${SHELL_STRIP_PADDING_X_PX}px;
        box-sizing: border-box;
      }

      .erp-sidebar__user-avatar {
        display: grid;
        width: 28px;
        height: 28px;
        flex: 0 0 28px;
        place-items: center;
        border-radius: 999px;
        background: #e6f1fb;
        color: #0c447c;
        font-size: 11px;
        font-weight: 600;
      }

      .erp-sidebar__user-copy {
        display: grid;
        min-width: 0;
        flex: 1 1 auto;
        gap: 1px;
      }

      .erp-sidebar__user-name {
        overflow: hidden;
        color: #0f172a;
        font-size: 12px;
        font-weight: 500;
        line-height: 1.2;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .erp-sidebar__user-role {
        color: #64748b;
        font-size: 10px;
        line-height: 1.2;
      }

      .erp-sidebar__logout {
        display: grid;
        width: 28px;
        height: 28px;
        flex: 0 0 28px;
        place-items: center;
        border: 0;
        border-radius: 8px;
        background: transparent;
        color: #64748b;
        cursor: pointer;
      }

      .erp-sidebar__logout:hover:not(:disabled) {
        background: #f1f5f9;
        color: #0f172a;
      }

      .erp-sidebar__logout:disabled {
        cursor: progress;
      }

      .erp-sidebar__logout lucide-icon {
        display: inline-flex;
        width: 15px;
        height: 15px;
      }

      .erp-sidebar__spinner {
        width: 12px;
        height: 12px;
        border: 2px solid #cbd5e1;
        border-top-color: #0c447c;
        border-radius: 999px;
        animation: erp-sidebar-spin 700ms linear infinite;
      }

      @keyframes erp-sidebar-spin {
        to {
          transform: rotate(360deg);
        }
      }

      .erp-sidebar__collapse {
        position: absolute;
        top: ${SHELL_HEADER_HEIGHT_PX + 14}px;
        right: -13px;
        z-index: 1;
        display: grid;
        width: 26px;
        height: 26px;
        place-items: center;
        border: 1px solid #e2e8f0;
        border-radius: 999px;
        background: #ffffff;
        color: #475569;
        cursor: pointer;
        box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
      }

      .erp-sidebar__collapse:hover {
        color: #0c447c;
        border-color: #cbd5e1;
      }

      .erp-sidebar__collapse lucide-icon {
        display: inline-flex;
        width: 14px;
        height: 14px;
      }

      .erp-sidebar__brand {
        display: flex;
        align-items: center;
        gap: 10px;
        margin: 12px 8px 0;
        border-radius: 10px;
        background: #f1f5f9;
        padding: 10px;
        box-sizing: border-box;
      }

      .erp-sidebar__brand-mark {
        display: grid;
        width: 28px;
        height: 28px;
        flex: 0 0 28px;
        place-items: center;
        border-radius: 6px;
        background: #0c447c;
        color: #ffffff;
      }

      .erp-sidebar__brand-mark lucide-icon {
        display: inline-flex;
        width: 16px;
        height: 16px;
      }

      .erp-sidebar__brand-copy {
        display: grid;
        min-width: 0;
        gap: 2px;
      }

      .erp-sidebar__brand-title {
        overflow: hidden;
        color: #0f172a;
        font-size: 13px;
        font-weight: 500;
        line-height: 1.2;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .erp-sidebar__brand-sub {
        color: #64748b;
        font-size: 11px;
        line-height: 1.2;
      }

      .erp-sidebar__nav {
        min-height: 0;
        flex: 1 1 auto;
        overflow-x: hidden;
        overflow-y: auto;
        /* Reserva el carril del scroll: al aparecer no corre el menú. */
        scrollbar-gutter: stable;
        padding: 14px 0 12px;
        scrollbar-color: #cbd5e1 transparent;
        scrollbar-width: thin;
      }

      .erp-sidebar__sections,
      .erp-sidebar__items {
        list-style: none;
        margin: 0;
        padding: 0;
      }

      /* minmax(0, 1fr): la columna no crece con la etiqueta más larga
         (sin esto el menú desbordaba 14px y aparecía scroll horizontal). */
      .erp-sidebar__sections {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: 6px;
      }

      .erp-sidebar__section-label {
        margin: 0 0 6px;
        padding: 0 16px;
        color: #64748b;
        font-size: 10px;
        font-weight: 650;
        letter-spacing: 0.08em;
        line-height: 1.2;
        text-transform: uppercase;
      }

      .erp-sidebar__section-toggle {
        display: flex;
        width: calc(100% - 16px);
        min-height: 36px;
        align-items: center;
        gap: 9px;
        margin: 0 8px;
        border: 0;
        border-radius: 8px;
        background: transparent;
        padding: 0 10px;
        color: #0f172a;
        font: inherit;
        font-size: 13px;
        font-weight: 600;
        text-align: left;
        cursor: pointer;
      }

      .erp-sidebar__section-toggle:hover {
        background: #f8fafc;
      }

      .erp-sidebar__section-toggle.has-active {
        color: #0c447c;
      }

      .erp-sidebar__section-chevron {
        display: inline-flex;
        width: 14px;
        height: 14px;
        flex: 0 0 14px;
        color: #94a3b8;
        transition: transform 140ms ease;
      }

      .erp-sidebar__section-toggle[aria-expanded='false'] .erp-sidebar__section-chevron {
        transform: rotate(-90deg);
      }

      .erp-sidebar__items {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: 2px;
      }

      /* Hijos del grupo con línea guía (patrón de árbol de navegación). */
      .erp-sidebar__items--nested {
        margin: 2px 0 4px 22px;
        border-left: 1px solid #e2e8f0;
        padding-left: 5px;
      }

      .erp-sidebar__items--nested .erp-sidebar__link {
        min-height: 34px;
        margin: 0 6px 0 0;
        padding: 0 8px;
      }

      .erp-sidebar__link {
        display: flex;
        min-height: 36px;
        align-items: center;
        gap: 9px;
        margin: 0 8px;
        border: 0.5px solid transparent;
        border-radius: 8px;
        padding: 0 10px;
        color: #64748b;
        font-size: 13px;
        font-weight: 500;
        text-decoration: none;
        transition:
          background-color 120ms ease,
          border-color 120ms ease,
          color 120ms ease;
      }

      .erp-sidebar__link:hover {
        background: #f8fafc;
        color: #0f172a;
      }

      .erp-sidebar__link.is-active {
        border-color: #cbd5e1;
        background: #ffffff;
        color: #0c447c;
        font-weight: 500;
      }

      .erp-sidebar__icon {
        display: inline-flex;
        width: 15px;
        height: 15px;
        flex: 0 0 15px;
        color: currentColor;
      }

      .erp-sidebar__item-label {
        flex: 1 1 auto;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .erp-sidebar__badge {
        flex: 0 0 auto;
        border-radius: 999px;
        background: #e6f1fb;
        padding: 2px 7px;
        color: #0c447c;
        font-size: 10px;
        font-weight: 600;
        line-height: 1.2;
      }

      .erp-sidebar__footer {
        display: grid;
        gap: 10px;
        margin-top: auto;
        border-top: 1px solid #e2e8f0;
        padding: 10px 8px 12px;
      }

      .erp-sidebar__footer-link {
        display: flex;
        min-height: 36px;
        align-items: center;
        gap: 9px;
        border-radius: 8px;
        padding: 0 10px;
        color: #64748b;
        font-size: 13px;
        font-weight: 500;
        text-decoration: none;
      }

      .erp-sidebar__footer-link:hover {
        background: #f8fafc;
        color: #0f172a;
      }

      .erp-sidebar__footer-link lucide-icon {
        width: 15px;
        height: 15px;
      }

      /* Colapsado: solo íconos; los grupos se muestran abiertos y planos. */
      .erp-sidebar--collapsed .erp-sidebar__user {
        flex-direction: column;
        justify-content: center;
        gap: 4px;
        height: auto;
        min-height: ${SHELL_HEADER_HEIGHT_PX}px;
        padding: 8px 0;
      }

      .erp-sidebar--collapsed .erp-sidebar__user-copy,
      .erp-sidebar--collapsed .erp-sidebar__brand-copy,
      .erp-sidebar--collapsed .erp-sidebar__item-label,
      .erp-sidebar--collapsed .erp-sidebar__badge,
      .erp-sidebar--collapsed .erp-sidebar__section-toggle,
      .erp-sidebar--collapsed .erp-sidebar__section-label {
        display: none;
      }

      .erp-sidebar--collapsed .erp-sidebar__brand {
        justify-content: center;
        padding: 8px 0;
      }

      .erp-sidebar--collapsed .erp-sidebar__nav {
        scrollbar-gutter: auto;
      }

      .erp-sidebar--collapsed .erp-sidebar__items--nested {
        margin: 0;
        border-left: 0;
        padding-left: 0;
      }

      .erp-sidebar--collapsed .erp-sidebar__items--nested .erp-sidebar__link {
        min-height: 36px;
        margin: 0 8px;
      }

      .erp-sidebar--collapsed .erp-sidebar__section + .erp-sidebar__section {
        border-top: 1px solid #eef2f6;
        padding-top: 6px;
      }

      .erp-sidebar--collapsed .erp-sidebar__link,
      .erp-sidebar--collapsed .erp-sidebar__footer-link {
        justify-content: center;
        padding: 0;
      }

      @media (max-width: 1024px) {
        .erp-sidebar {
          z-index: 40;
          width: ${SHELL_NAV_WIDTH_PX}px !important;
          transform: translateX(-100%);
          transition: transform 180ms ease;
          box-shadow: none;
          visibility: visible;
          pointer-events: none;
        }

        .erp-sidebar--open {
          transform: translateX(0);
          pointer-events: auto;
          box-shadow: 2px 0 12px rgba(15, 23, 42, 0.12);
        }

        .erp-sidebar__collapse {
          display: none;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .erp-sidebar,
        .erp-sidebar__section-chevron {
          transition: none;
        }
      }
    `,
  ],
})
export class SidebarComponent implements OnInit {
  readonly buildingIcon = Building2Icon;
  readonly settingsIcon = SettingsIcon;
  readonly chevronDownIcon = ChevronDownIcon;
  readonly collapseIcon = ChevronsLeftIcon;
  readonly expandIcon = ChevronsRightIcon;
  readonly logOutIcon = LogOutIcon;
  readonly footerConfig = SHELL_NAV_FOOTER_CONFIG;

  private readonly auth = inject(AuthService);
  private readonly permisosRemuneraciones = inject(ErpPermisosRemuneracionesService);
  private readonly periodoActivo = inject(PeriodoActivoService);
  private readonly empresaActiva = inject(EmpresaActivaService);
  private readonly router = inject(Router);
  readonly navUi = inject(ShellNavUiService);
  readonly cerrandoSesion = signal(false);

  /**
   * Modo solo íconos efectivo: la preferencia de escritorio no aplica al
   * drawer móvil, que siempre se muestra con etiquetas.
   */
  readonly soloIconos = computed(() => this.navUi.navCollapsed() && !this.navUi.mobileNavOpen());

  readonly navWidth = computed(() =>
    this.soloIconos() ? SHELL_NAV_COLLAPSED_WIDTH_PX : SHELL_NAV_WIDTH_PX,
  );

  /** URL actual; alimenta el resaltado y la apertura de grupos. */
  private readonly urlActual = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  /** Grupos que el usuario abrió/cerró a mano (por label). */
  private readonly seccionesElegidas = signal<Record<string, boolean>>({});

  /**
   * Al llegar a una pantalla, su grupo vuelve a abrirse aunque se hubiera
   * plegado a mano: así nunca queda oculto dónde está el usuario. Plegarlo
   * sigue funcionando mientras se permanece en la pantalla.
   */
  private readonly abrirGrupoAlNavegar = effect(() => {
    const url = this.urlActual();
    untracked(() =>
      this.seccionesElegidas.update((actual) => {
        const siguiente = { ...actual };
        for (const section of SHELL_NAV_SECTIONS) {
          if (section.items.some((item) => itemCoincideConUrl(item, url))) {
            delete siguiente[section.label];
          }
        }
        return siguiente;
      }),
    );
  });

  readonly menuSections = computed(() => {
    const permisos = this.permisosRemuneraciones.permisosModulos();
    return SHELL_NAV_SECTIONS.map((section) => ({
      ...section,
      items: section.items.filter(
        (item) => !item.modulo || permisos[item.modulo]?.ver === true,
      ),
    })).filter((section) => section.items.length > 0);
  });

  ngOnInit(): void {
    void this.permisosRemuneraciones.asegurarPermisosPerfil();
  }

  readonly mesPeriodoBadge = computed(() => mesCortoDesdeYm(this.periodoActivo.periodoYm()));

  readonly inicialesUsuario = computed(() => {
    const user = this.auth.currentUser();
    const meta = user?.user_metadata as Record<string, unknown> | undefined;
    const nombre = typeof meta?.['full_name'] === 'string' ? meta['full_name'] : this.auth.currentEmail() ?? 'U';
    const parts = nombre.trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return (parts[0]?.[0] ?? 'U').toUpperCase();
  });

  readonly nombreUsuario = computed(() => {
    const user = this.auth.currentUser();
    const meta = user?.user_metadata as Record<string, unknown> | undefined;
    if (typeof meta?.['full_name'] === 'string' && meta['full_name'].trim()) {
      return meta['full_name'].trim();
    }
    const email = this.auth.currentEmail();
    if (email) {
      return email.split('@')[0] ?? 'Usuario';
    }
    return 'Usuario';
  });

  readonly rolUsuario = computed(() =>
    etiquetaRolRemuneraciones(this.permisosRemuneraciones.rol()),
  );

  readonly mostrarFooterLink = computed(() =>
    this.footerConfig.soloAdminSistema
      ? this.permisosRemuneraciones.rol() === 'admin_sistema'
      : true,
  );

  badgeFor(item: ShellNavItem): string | null {
    if (item.badgeKey === 'periodoMes') {
      return this.mesPeriodoBadge();
    }
    return null;
  }

  contieneRutaActiva(section: ShellNavSection): boolean {
    const url = this.urlActual();
    return section.items.some((item) => itemCoincideConUrl(item, url));
  }

  isSectionOpen(section: ShellNavSection): boolean {
    if (!section.collapsible || this.soloIconos()) return true;
    // Manda lo que el usuario eligió a mano; si no eligió, el grupo de la
    // pantalla activa se abre y el resto usa `defaultOpen`. La elección manual
    // del grupo activo se olvida al navegar (ver `abrirGrupoAlNavegar`).
    const elegido = this.seccionesElegidas()[section.label];
    return elegido ?? (this.contieneRutaActiva(section) || (section.defaultOpen ?? true));
  }

  toggleSection(section: ShellNavSection): void {
    const abierto = this.isSectionOpen(section);
    this.seccionesElegidas.update((actual) => ({ ...actual, [section.label]: !abierto }));
  }

  async cerrarSesion(): Promise<void> {
    this.cerrandoSesion.set(true);
    try {
      await this.auth.logout();
      this.empresaActiva.limpiar();
      await this.router.navigateByUrl('/login');
    } finally {
      this.cerrandoSesion.set(false);
    }
  }
}
