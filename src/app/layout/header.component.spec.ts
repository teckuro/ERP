import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { Home, Menu } from 'lucide-angular/src/icons';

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

  it('respeta la altura del shell y no muestra período ni CTA (viven en el panel derecho)', () => {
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
    expect(fixture.nativeElement.querySelector('.erp-shell-header__title h1')?.textContent).toContain(
      'Administrador de nóminas',
    );
  });

  it('muestra breadcrumb de fallback de ruta', () => {
    shellContext.applyRouteFallback('/reportes');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Reportes');
  });

  it('oculta Volver en el inicio', () => {
    expect(fixture.nativeElement.querySelector('.erp-shell-header__back')).toBeNull();
  });

  it('el botón de menú alterna el drawer móvil vía ShellNavUiService', () => {
    const btn = fixture.nativeElement.querySelector('.erp-shell-header__menu-btn') as HTMLButtonElement;
    expect(btn).toBeTruthy();
    expect(btn.getAttribute('aria-controls')).toBe('erp-shell-nav');
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(navUi.mobileNavOpen()).toBe(false);

    btn.click();
    fixture.detectChanges();
    expect(navUi.mobileNavOpen()).toBe(true);
    expect(btn.getAttribute('aria-expanded')).toBe('true');

    btn.click();
    fixture.detectChanges();
    expect(navUi.mobileNavOpen()).toBe(false);
    expect(btn.getAttribute('aria-expanded')).toBe('false');
  });

  it('el botón del panel tiene tooltip que explica qué hace', () => {
    expect(fixture.nativeElement.querySelector('app-tooltip .erp-shell-header__panel-btn')).toBeTruthy();
    expect(fixture.componentInstance.tooltipPanel()).toBe(
      'Ocultar el panel derecho para ganar ancho. Ahí está el período de trabajo.',
    );
    navUi.toggleContextPanel();
    expect(fixture.componentInstance.tooltipPanel()).toBe('Mostrar el panel derecho con el período de trabajo.');
  });

  it('el botón del panel alterna el panel de contexto', () => {
    const btn = fixture.nativeElement.querySelector('.erp-shell-header__panel-btn') as HTMLButtonElement;
    expect(btn.getAttribute('aria-controls')).toBe('erp-shell-panel');
    expect(btn.getAttribute('aria-expanded')).toBe('true');

    btn.click();
    fixture.detectChanges();
    expect(navUi.contextPanelVisible()).toBe(false);
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(btn.getAttribute('aria-label')).toBe('Mostrar panel de contexto');
  });
});
