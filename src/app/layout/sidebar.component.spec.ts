import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import {
  BarChart3,
  Building2,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  ClipboardList,
  FileCheck2,
  FileText,
  HeartPulse,
  TreePalm,
  FileSignature,
  Home,
  Landmark,
  LayoutDashboard,
  Layers,
  MessageCircle,
  Repeat,
  Settings,
  Shield,
  SlidersHorizontal,
  Tags,
  UserCheck,
  Users,
} from 'lucide-angular/src/icons';
import { Component, signal } from '@angular/core';
import { AuthService } from '../core/auth/auth.service';
import { ErpPermisosRemuneracionesService } from '../core/auth/erp-permisos-remuneraciones.service';
import { permisosPorDefectoDesdeRol } from '../core/auth/erp-permisos-modulos.rules';
import type { RolRemuneracionesLogico } from '../core/auth/erp-rol-remuneraciones.models';
import { PeriodoActivoService } from '../core/services/periodo-activo.service';
import { SidebarComponent } from './sidebar.component';
import { ShellNavUiService } from './shell-nav-ui.service';
import { EmpresaActivaService } from '../core/services/empresa-activa.service';
import {
  SHELL_HEADER_HEIGHT_PX,
  SHELL_NAV_COLLAPSED_WIDTH_PX,
  SHELL_NAV_WIDTH_PX,
} from './shell-navigation.config';

@Component({ standalone: true, template: '' })
class PaginaVacia {}

describe('SidebarComponent', () => {
  const rol = signal<RolRemuneracionesLogico>('admin_sistema');
  const nombreEmpresa = signal<string | null>('Empresa Demo SpA');
  let fixture: ComponentFixture<SidebarComponent>;

  beforeEach(async () => {
    localStorage.clear();
    rol.set('admin_sistema');
    nombreEmpresa.set('Empresa Demo SpA');
    await TestBed.configureTestingModule({
      imports: [
        SidebarComponent,
        LucideAngularModule.pick({
          BarChart3,
          Building2,
          CalendarCheck,
          CalendarClock,
          CalendarDays,
          CalendarPlus,
          ClipboardList,
          FileCheck2,
          FileText,
          HeartPulse,
          TreePalm,
          FileSignature,
          Home,
          Landmark,
          LayoutDashboard,
          Layers,
          MessageCircle,
          Repeat,
          Settings,
          Shield,
          SlidersHorizontal,
          Tags,
          UserCheck,
          Users,
        }),
      ],
      providers: [
        provideRouter([{ path: 'remuneraciones/novedades-mensuales', component: PaginaVacia }]),
        {
          provide: AuthService,
          useValue: {
            currentUser: () =>
              ({
                email: 'rrhh@empresa.cl',
                user_metadata: { full_name: 'RRHH Demo' },
                app_metadata: { role: 'admin' },
              }) as never,
            currentEmail: () => 'rrhh@empresa.cl',
          },
        },
        {
          provide: ErpPermisosRemuneracionesService,
          useValue: {
            rol,
            permisosModulos: () => permisosPorDefectoDesdeRol(rol()),
            asegurarPermisosPerfil: async () => undefined,
          },
        },
        {
          provide: EmpresaActivaService,
          useValue: { limpiar: () => undefined, empresaActivaNombre: nombreEmpresa },
        },
        {
          provide: PeriodoActivoService,
          useValue: {
            periodoYm: signal('2026-05'),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SidebarComponent);
    fixture.detectChanges();
  });

  it('muestra la empresa activa en el menú y vuelve al genérico sin empresa', () => {
    const titulo = () =>
      fixture.nativeElement.querySelector('.erp-sidebar__brand-title') as HTMLElement;
    expect(titulo().textContent?.trim()).toBe('Empresa Demo SpA');
    expect(titulo().getAttribute('title')).toBe('Empresa Demo SpA');
    nombreEmpresa.set(null);
    fixture.detectChanges();
    expect(titulo().textContent?.trim()).toBe('Empresa ERP');
  });

  it('usa el ancho del shell y los grupos del ciclo mensual', () => {
    const aside = fixture.nativeElement.querySelector('.erp-sidebar') as HTMLElement;
    expect(aside.style.width).toBe(`${SHELL_NAV_WIDTH_PX}px`);
    // La franja de la empresa se alinea con la cabecera de la pantalla.
    const franjaEmpresa = fixture.nativeElement.querySelector('.erp-sidebar__brand') as HTMLElement;
    expect(getComputedStyle(franjaEmpresa).height).toBe(`${SHELL_HEADER_HEIGHT_PX}px`);
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Inicio');
    expect(text).toContain('Proceso del mes');
    expect(text).toContain('Personas');
    expect(text).toContain('Configuración');
    expect(text).toContain('Nóminas');
    expect(text).toContain('Reportes');
    expect(text).not.toContain('Trabajadores');
  });

  it('marca activo con borde completo sin active-dot', () => {
    expect(fixture.nativeElement.querySelector('.active-dot')).toBeNull();
    const link = fixture.nativeElement.querySelector('.erp-sidebar__link.is-active') as HTMLElement | null;
    if (link) {
      const border = getComputedStyle(link).borderWidth;
      expect(border).not.toBe('0px');
    }
  });

  it('expone id de navegación y clase abierta según ShellNavUiService', () => {
    const aside = fixture.nativeElement.querySelector('#erp-shell-nav') as HTMLElement;
    expect(aside).toBeTruthy();
    expect(aside.classList.contains('erp-sidebar--open')).toBe(false);

    const navUi = TestBed.inject(ShellNavUiService);
    navUi.openNav();
    fixture.detectChanges();
    expect(aside.classList.contains('erp-sidebar--open')).toBe(true);

    navUi.closeNav();
    fixture.detectChanges();
    expect(aside.classList.contains('erp-sidebar--open')).toBe(false);
  });

  it('expone Salir con nombre accesible (lo usan los e2e)', () => {
    const salir = fixture.nativeElement.querySelector('.erp-sidebar__logout') as HTMLButtonElement;
    expect(salir.getAttribute('aria-label')).toBe('Salir');
  });

  it('la empresa va arriba; el usuario y Salir, al final del menú, también plegado', () => {
    const salir = () =>
      [...fixture.nativeElement.querySelectorAll('.erp-sidebar__logout')] as HTMLButtonElement[];
    const usuario = () => fixture.nativeElement.querySelector('.erp-sidebar__user') as HTMLElement;
    const aside = fixture.nativeElement.querySelector('.erp-sidebar') as HTMLElement;
    const menu = fixture.nativeElement.querySelector('.erp-sidebar nav') as HTMLElement;
    const vaAntes = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(salir()).toHaveLength(1);
    expect(usuario().contains(salir()[0])).toBe(true);
    expect(vaAntes(aside.querySelector('.erp-sidebar__brand')!, menu)).toBe(true);
    expect(vaAntes(menu, usuario())).toBe(true);

    TestBed.inject(ShellNavUiService).toggleNavCollapsed();
    fixture.detectChanges();
    expect(salir()).toHaveLength(1);
    expect(salir()[0].getAttribute('aria-label')).toBe('Salir');
    expect(usuario().contains(salir()[0])).toBe(true);
    expect(usuario().getAttribute('title')).toContain('RRHH Demo');
  });

  it('Administrador está en el menú solo para el administrador del sistema', () => {
    const enlace = () => fixture.nativeElement.querySelector('nav a[href="/administracion"]');
    expect(enlace()).toBeTruthy();

    rol.set('admin_remuneraciones');
    fixture.detectChanges();
    expect(enlace()).toBeNull();
  });

  it('colapsa a íconos con el botón del borde y lo recuerda', () => {
    const aside = fixture.nativeElement.querySelector('.erp-sidebar') as HTMLElement;
    const btn = fixture.nativeElement.querySelector('.erp-sidebar__collapse') as HTMLButtonElement;
    expect(btn.getAttribute('aria-expanded')).toBe('true');

    btn.click();
    fixture.detectChanges();
    expect(aside.classList.contains('erp-sidebar--collapsed')).toBe(true);
    expect(aside.style.width).toBe(`${SHELL_NAV_COLLAPSED_WIDTH_PX}px`);
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(localStorage.getItem('erp.shell.navColapsada')).toBe('1');
    const link = fixture.nativeElement.querySelector('.erp-sidebar__link') as HTMLElement;
    expect(link.getAttribute('title')).toBeTruthy();
  });

  it('al navegar a una pantalla reabre su grupo aunque se hubiera plegado', async () => {
    const toggleProceso = () =>
      [...(fixture.nativeElement.querySelectorAll('.erp-sidebar__section-toggle') as NodeListOf<HTMLButtonElement>)].find(
        (b) => b.textContent?.includes('Proceso del mes'),
      )!;

    toggleProceso().click();
    fixture.detectChanges();
    expect(toggleProceso().getAttribute('aria-expanded')).toBe('false');

    await TestBed.inject(Router).navigateByUrl('/remuneraciones/novedades-mensuales');
    fixture.detectChanges();
    expect(toggleProceso().getAttribute('aria-expanded')).toBe('true');
    expect(toggleProceso().classList).toContain('has-active');
  });

  it('en viewport estrecho queda como franja de íconos y el botón del borde la despliega', () => {
    const navUi = TestBed.inject(ShellNavUiService);
    // Equivale a matchMedia(SHELL_CONSULTA_ESTRECHO) con un ancho de 1024 px o menos.
    navUi['estrecho'].set(true);
    fixture.detectChanges();
    const aside = fixture.nativeElement.querySelector('.erp-sidebar') as HTMLElement;
    const btn = fixture.nativeElement.querySelector('.erp-sidebar__collapse') as HTMLButtonElement;
    expect(aside.classList.contains('erp-sidebar--collapsed')).toBe(true);
    expect(aside.style.width).toBe(`${SHELL_NAV_COLLAPSED_WIDTH_PX}px`);
    expect(btn.getAttribute('aria-label')).toBe('Expandir menú lateral');
    expect(btn.getAttribute('aria-expanded')).toBe('false');

    btn.click();
    fixture.detectChanges();
    expect(navUi.mobileNavOpen()).toBe(true);
    expect(aside.classList.contains('erp-sidebar--open')).toBe(true);
    expect(aside.style.width).toBe(`${SHELL_NAV_WIDTH_PX}px`);
    expect(btn.getAttribute('aria-label')).toBe('Colapsar menú lateral');
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    expect(localStorage.getItem('erp.shell.navColapsada')).toBeNull();

    btn.click();
    fixture.detectChanges();
    expect(navUi.mobileNavOpen()).toBe(false);
    expect(aside.classList.contains('erp-sidebar--collapsed')).toBe(true);
  });

  it('Salir usa un ícono distinto de los de colapsar y expandir', () => {
    const { logOutIcon, collapseIcon, expandIcon } = fixture.componentInstance;
    expect(logOutIcon).not.toBe(collapseIcon);
    expect(logOutIcon).not.toBe(expandIcon);
    const salir = fixture.nativeElement.querySelector('.erp-sidebar__logout') as HTMLButtonElement;
    expect(salir.getAttribute('title')).toBe('Cerrar sesión');
  });

  it('el drawer móvil ignora el modo solo íconos de escritorio', () => {
    const navUi = TestBed.inject(ShellNavUiService);
    navUi.toggleNavCollapsed();
    navUi.openNav();
    fixture.detectChanges();
    const aside = fixture.nativeElement.querySelector('.erp-sidebar') as HTMLElement;
    expect(aside.classList.contains('erp-sidebar--collapsed')).toBe(false);
    expect(aside.style.width).toBe(`${SHELL_NAV_WIDTH_PX}px`);
  });

  it('pliega y despliega un grupo desde su encabezado', () => {
    const toggles = fixture.nativeElement.querySelectorAll(
      '.erp-sidebar__section-toggle',
    ) as NodeListOf<HTMLButtonElement>;
    const proceso = [...toggles].find((b) => b.textContent?.includes('Proceso del mes'))!;
    expect(proceso.getAttribute('aria-expanded')).toBe('true');
    expect(fixture.nativeElement.textContent).toContain('Movimientos');

    proceso.click();
    fixture.detectChanges();
    expect(proceso.getAttribute('aria-expanded')).toBe('false');
    expect(fixture.nativeElement.textContent).not.toContain('Movimientos');
  });
});
