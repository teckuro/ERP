import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LucideAngularModule, Printer } from 'lucide-angular';
import { Home, Menu } from 'lucide-angular/src/icons';

import { vi } from 'vitest';

import { HeaderComponent } from './header.component';
import { SHELL_HEADER_HEIGHT_PX } from './shell-navigation.config';
import { ShellNavUiService } from './shell-nav-ui.service';
import { ShellPageContextService } from './shell-page-context.service';

describe('HeaderComponent', () => {
  let fixture: ComponentFixture<HeaderComponent>;
  let shellContext: ShellPageContextService;
  let navUi: ShellNavUiService;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [HeaderComponent, LucideAngularModule.pick({ Home, Menu })],
      providers: [provideRouter([]), ShellPageContextService, ShellNavUiService],
    }).compileComponents();

    shellContext = TestBed.inject(ShellPageContextService);
    navUi = TestBed.inject(ShellNavUiService);
    fixture = TestBed.createComponent(HeaderComponent);
    fixture.detectChanges();
  });

  it('respeta la altura del shell y no muestra período (vive en el panel) ni CTA sin acción', () => {
    const header = fixture.nativeElement.querySelector('.erp-shell-header') as HTMLElement;
    expect(header.style.height).toBe(`${SHELL_HEADER_HEIGHT_PX}px`);
    expect(fixture.nativeElement.querySelector('.erp-shell-header__period-trigger')).toBeNull();
    expect(fixture.nativeElement.querySelector('.erp-shell-header__cta')).toBeNull();
  });

  it('renderiza breadcrumb y título desde el contexto', () => {
    shellContext.setContext({
      breadcrumbs: [
        { label: 'Remuneraciones', path: '/remuneraciones/nominas' },
        { label: 'Nómina mensual' },
      ],
      pageTitle: 'Administrador de nóminas',
    });
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Remuneraciones');
    expect(text).toContain('Nómina mensual');
    expect(fixture.nativeElement.querySelector('h1.erp-shell-header__title')?.textContent).toContain(
      'Administrador de nóminas',
    );
  });

  it('muestra la descripción de la pantalla en un ícono, no como texto bajo el título', () => {
    shellContext.setContext({
      breadcrumbs: [{ label: 'Licencias médicas' }],
      pageTitle: 'Licencias médicas',
      pageSubtitle: 'Revise folio, trabajador y vigencia.',
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.erp-shell-header p')).toBeNull();
    const info = fixture.nativeElement.querySelector('.erp-shell-header__info') as HTMLButtonElement | null;
    expect(info?.getAttribute('aria-label')).toContain('Revise folio, trabajador y vigencia.');
  });

  const cta = () => fixture.nativeElement.querySelector('.erp-shell-header__cta') as HTMLButtonElement | null;

  it('muestra la acción principal y dispara su handler', () => {
    const invocar = vi.spyOn(shellContext, 'invokePrimaryAction');
    shellContext.setContext({
      breadcrumbs: [],
      primaryAction: { label: 'Continuar', disabled: false, loading: false, actionId: 'avanzarPaso' },
    });
    fixture.detectChanges();

    expect(cta()?.textContent).toContain('Continuar');
    expect(cta()?.getAttribute('data-testid')).toBe('avanzarPaso');
    expect(cta()?.getAttribute('title')).toBe('Continuar');
    cta()?.click();
    expect(invocar).toHaveBeenCalledOnce();
  });

  it('muestra el avance como nota y la X con su nombre', () => {
    const ejecutar = vi.fn();
    shellContext.setContext({
      breadcrumbs: [{ label: 'Empleados' }],
      nota: 'Paso 6 de 10',
      cerrar: { label: 'Cerrar el alta', ejecutar },
    });
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const equis = host.querySelector<HTMLButtonElement>('[data-testid="cabecera-cerrar"]');

    expect(host.querySelector('.erp-shell-header__nota')?.textContent).toBe('Paso 6 de 10');
    expect(equis?.getAttribute('aria-label')).toBe('Cerrar el alta');
    expect(equis?.textContent?.trim()).toBe('');
    equis?.click();
    expect(ejecutar).toHaveBeenCalledOnce();
  });

  it('cambia de mes con las flechas y muestra los íconos de la pantalla', () => {
    const siguiente = vi.fn();
    const ejecutar = vi.fn();
    shellContext.setContext({
      breadcrumbs: [{ label: 'Liquidaciones' }, { label: 'Octubre 2026' }],
      mes: { etiqueta: 'Octubre 2026', anterior: null, siguiente },
      iconos: [{ id: 'imprimir', label: 'Imprimir todas', icono: Printer, ejecutar }],
    });
    fixture.detectChanges();
    const boton = (id: string) =>
      (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
        `[data-testid="${id}"]`,
      )!;

    expect(boton('mes-anterior').disabled).toBe(true);
    boton('mes-siguiente').click();
    boton('cabecera-imprimir').click();
    expect(siguiente).toHaveBeenCalledOnce();
    expect(ejecutar).toHaveBeenCalledOnce();
    // En móvil el mes va en la franja y el título es la pantalla.
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.erp-shell-header__solo-movil')
        ?.textContent,
    ).toBe('Liquidaciones');
  });

  it('acción bloqueada: deshabilitada, conserva su nombre y explica el motivo en el tooltip', () => {
    shellContext.setContext({
      breadcrumbs: [],
      primaryAction: {
        label: 'Continuar',
        disabled: true,
        actionId: 'avanzarPaso',
        tooltip: 'Complete Dotación para continuar.',
      },
    });
    fixture.detectChanges();

    expect(cta()?.disabled).toBe(true);
    expect(cta()?.getAttribute('title')).toBeNull();
    expect(cta()?.getAttribute('aria-label')).toBeNull();
    expect(cta()?.closest('app-tooltip')).toBeTruthy();
  });

  it('acción cargando: ocupada y deshabilitada', () => {
    shellContext.setContext({
      breadcrumbs: [],
      primaryAction: { label: 'Guardar', loading: true, actionId: 'guardar' },
    });
    fixture.detectChanges();

    expect(cta()?.disabled).toBe(true);
    expect(cta()?.getAttribute('aria-busy')).toBe('true');
    expect(fixture.nativeElement.querySelector('.erp-shell-header__spinner')).toBeTruthy();
  });

  it('muestra breadcrumb de fallback de ruta', () => {
    shellContext.applyRouteFallback('/reportes');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Reportes');
  });

  it('no ofrece botón Volver: se regresa por las migas', () => {
    shellContext.setContext({
      breadcrumbs: [{ label: 'Empresas', path: '/empresas' }, { label: 'Ficha empresa' }],
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).not.toContain('Volver');
    const padre = fixture.nativeElement.querySelector(
      '.erp-shell-header__crumb-item--parent a',
    ) as HTMLAnchorElement;
    expect(padre.getAttribute('href')).toBe('/empresas');
  });

  it('muestra la ruta completa en una línea y el título una sola vez, al final', () => {
    shellContext.setContext({
      breadcrumbs: [
        { label: 'Remuneraciones', path: '/remuneraciones/nominas' },
        { label: 'Nóminas', path: '/remuneraciones/nominas' },
        { label: 'Nómina Junio 2026' },
        { label: 'Cálculo' },
      ],
      pageTitle: 'Cálculo',
    });
    fixture.detectChanges();

    const niveles = [
      ...fixture.nativeElement.querySelectorAll('.erp-shell-header__crumb, .erp-shell-header__title'),
    ].map((el) => (el as HTMLElement).textContent?.trim());
    expect(niveles).toEqual(['Proceso del mes', 'Nóminas', 'Nómina Junio 2026', 'Cálculo']);
    const paraVolver = fixture.nativeElement.querySelector(
      '.erp-shell-header__crumb-item--parent a',
    ) as HTMLAnchorElement | null;
    expect(paraVolver?.getAttribute('href')).toBe('/remuneraciones/nominas');
    const actual = fixture.nativeElement.querySelector('h1') as HTMLElement;
    expect(actual.getAttribute('aria-current')).toBe('page');
    const nav = fixture.nativeElement.querySelector('nav') as HTMLElement;
    expect(nav.contains(actual)).toBe(true);
  });

  it('no repite el botón del menú: el menú lateral se abre desde su propio borde', () => {
    expect(fixture.nativeElement.querySelector('.erp-shell-header__menu-btn')).toBeNull();
  });

  it('el botón del panel tiene tooltip que explica qué hace', () => {
    expect(fixture.nativeElement.querySelector('app-tooltip .erp-shell-header__panel-btn')).toBeTruthy();
    expect(fixture.componentInstance.tooltipPanel()).toBe(
      'Mostrar el panel derecho con el período de trabajo.',
    );
    navUi.toggleContextPanel();
    expect(fixture.componentInstance.tooltipPanel()).toBe(
      'Ocultar el panel derecho. Ahí está el período de trabajo.',
    );
  });

  it('el botón del panel alterna el panel de contexto', () => {
    const btn = fixture.nativeElement.querySelector('.erp-shell-header__panel-btn') as HTMLButtonElement;
    expect(btn.getAttribute('aria-controls')).toBe('erp-shell-panel');
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(btn.getAttribute('aria-label')).toBe('Mostrar panel de contexto');

    btn.click();
    fixture.detectChanges();
    expect(navUi.contextPanelOpen()).toBe(true);
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    expect(btn.getAttribute('aria-label')).toBe('Ocultar panel de contexto');
  });
});
