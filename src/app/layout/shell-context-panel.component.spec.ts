import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { PeriodoActivoService } from '../core/services/periodo-activo.service';
import { ShellContextPanelComponent } from './shell-context-panel.component';
import { ShellNavUiService } from './shell-nav-ui.service';
import { ShellPageContextService } from './shell-page-context.service';

@Component({ standalone: true, template: '' })
class PaginaVacia {}

describe('ShellContextPanelComponent', () => {
  let fixture: ComponentFixture<ShellContextPanelComponent>;
  let shellContext: ShellPageContextService;
  let navUi: ShellNavUiService;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [ShellContextPanelComponent],
      providers: [
        provideRouter([{ path: 'empleados', component: PaginaVacia }]),
        ShellPageContextService,
        ShellNavUiService,
        {
          provide: PeriodoActivoService,
          useValue: {
            periodoYm: signal('2026-05'),
            etiqueta: () => 'Mayo 2026',
            setPeriodoYm: () => undefined,
          },
        },
      ],
    }).compileComponents();

    shellContext = TestBed.inject(ShellPageContextService);
    navUi = TestBed.inject(ShellNavUiService);
    fixture = TestBed.createComponent(ShellContextPanelComponent);
    fixture.detectChanges();
  });

  const query = <T extends Element>(selector: string): T | null =>
    fixture.nativeElement.querySelector(selector) as T | null;

  it('muestra el período activo y su ayuda en una pantalla que lo usa', () => {
    const actual = query<HTMLButtonElement>('.erp-shell-periodo__actual')!;
    expect(actual.textContent).toContain('Mayo');
    expect(actual.textContent).toContain('2026');
    expect(actual.getAttribute('aria-expanded')).toBe('false');
    expect(query('app-field-help-tip')).toBeTruthy();
  });

  it('no aparece en pantallas que no usan el período ni publican estado', async () => {
    await TestBed.inject(Router).navigateByUrl('/empleados');
    fixture.detectChanges();
    expect(query('.erp-shell-panel')).toBeNull();
  });

  it('en una pantalla sin período aparece solo con el estado', async () => {
    await TestBed.inject(Router).navigateByUrl('/empleados');
    shellContext.setContext({
      breadcrumbs: [],
      primaryAction: { label: 'Ver liquidaciones', actionId: 'verLiquidaciones' },
    });
    fixture.detectChanges();
    expect(query('.erp-shell-panel')).toBeNull();

    shellContext.setContext({ breadcrumbs: [], statusChip: { label: 'Borrador', tone: 'neutral' } });
    fixture.detectChanges();
    expect(query('.erp-shell-panel')).toBeTruthy();
    expect(query('.erp-shell-periodo')).toBeNull();
  });

  it('avisa si el período aplica a la pantalla actual (Resumen en "/")', () => {
    const uso = query('.erp-shell-periodo__uso')!;
    expect(uso.classList).toContain('erp-shell-periodo__uso--aplica');
    expect(uso.textContent).toContain('Aplica a esta pantalla');
  });

  it('la tarjeta de período abre el modal y al cerrarlo devuelve el foco', () => {
    const trigger = query<HTMLButtonElement>('.erp-shell-periodo__actual')!;
    expect(trigger.getAttribute('aria-haspopup')).toBe('dialog');
    trigger.click();
    fixture.detectChanges();
    expect(query('app-periodo-trabajo-modal')).toBeTruthy();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');

    query<HTMLButtonElement>('.erp-periodo-modal__btn.is-secundario')!.click();
    fixture.detectChanges();
    expect(query('app-periodo-trabajo-modal')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('muestra el chip de estado y el motivo del bloqueo, sin la acción', () => {
    shellContext.setContext({
      breadcrumbs: [{ label: 'Nómina mensual' }],
      statusChip: { label: 'Sin generar', tone: 'neutral' },
      primaryAction: {
        label: 'Continuar',
        disabled: true,
        actionId: 'avanzarPaso',
        tooltip: 'Completa Dotación para continuar.',
      },
    });
    fixture.detectChanges();

    expect(query('.erp-shell-panel__chip')?.textContent).toContain('Sin generar');
    expect(query('.erp-shell-panel__hint')?.textContent).toContain('Completa Dotación para continuar.');
    expect(query('[data-testid="avanzarPaso"]')).toBeNull();
  });

  it('parte cerrado; el botón cerrar lo oculta y devuelve el foco al encabezado', () => {
    const botonEncabezado = document.createElement('button');
    botonEncabezado.setAttribute('aria-controls', 'erp-shell-panel');
    document.body.append(botonEncabezado);

    expect(query('.erp-shell-panel--open')).toBeNull();
    navUi.toggleContextPanel();
    fixture.detectChanges();
    expect(query('.erp-shell-panel--open')).toBeTruthy();

    query<HTMLButtonElement>('.erp-shell-panel__close')!.click();
    fixture.detectChanges();
    expect(navUi.contextPanelOpen()).toBe(false);
    expect(query('.erp-shell-panel--open')).toBeNull();
    expect(document.activeElement).toBe(botonEncabezado);
    botonEncabezado.remove();
  });
});
