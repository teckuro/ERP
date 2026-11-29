import { vi } from 'vitest';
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
    expect(query('.erp-shell-panel__cta')).toBeNull();
  });

  it('no aparece en pantallas que no usan el período ni publican acciones', async () => {
    await TestBed.inject(Router).navigateByUrl('/empleados');
    fixture.detectChanges();
    expect(query('.erp-shell-panel')).toBeNull();
  });

  it('en una pantalla sin período aparece solo con la acción principal', async () => {
    await TestBed.inject(Router).navigateByUrl('/empleados');
    shellContext.setContext({
      breadcrumbs: [],
      primaryAction: { label: 'Ver liquidaciones', actionId: 'verLiquidaciones' },
    });
    fixture.detectChanges();
    expect(query('.erp-shell-panel')).toBeTruthy();
    expect(query('.erp-shell-periodo')).toBeNull();
    expect(query('.erp-shell-panel__cta')).toBeTruthy();
  });

  it('avisa si el período aplica a la pantalla actual (Resumen en "/")', () => {
    const uso = query('.erp-shell-periodo__uso')!;
    expect(uso.classList).toContain('erp-shell-periodo__uso--aplica');
    expect(uso.textContent).toContain('Aplica a esta pantalla');
  });

  it('cambia el período navegando de año y eligiendo un mes', () => {
    const periodo = TestBed.inject(PeriodoActivoService) as { setPeriodoYm: (ym: string) => void };
    const setSpy = vi.spyOn(periodo, 'setPeriodoYm');

    query<HTMLButtonElement>('.erp-shell-periodo__actual')!.click();
    fixture.detectChanges();
    const meses = fixture.nativeElement.querySelectorAll('.erp-shell-periodo__mes') as NodeListOf<HTMLButtonElement>;
    expect(meses).toHaveLength(12);
    expect(meses[4].getAttribute('aria-pressed')).toBe('true');

    query<HTMLButtonElement>('[aria-label="Año anterior"]')!.click();
    fixture.detectChanges();
    expect(meses[4].getAttribute('aria-pressed')).toBe('false');
    meses[3].click();
    fixture.detectChanges();

    expect(setSpy).toHaveBeenCalledWith('2025-04');
    expect(query('.erp-shell-periodo__picker')).toBeNull();
  });

  it('muestra chip de estado y CTA cuando el contexto los registra', () => {
    shellContext.setContext({
      breadcrumbs: [{ label: 'Nómina mensual' }],
      statusChip: { label: 'Sin generar', tone: 'neutral' },
      primaryAction: { label: 'Generar nómina', disabled: true, loading: false, actionId: 'validarPeriodo' },
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Sin generar');
    expect(query('.erp-shell-panel__empty')).toBeNull();
    const cta = query<HTMLButtonElement>('.erp-shell-panel__cta');
    expect(cta?.disabled).toBe(true);
    expect(cta?.getAttribute('data-testid')).toBe('validarPeriodo');
  });

  it('propaga el tooltip de la primaryAction como [title] y [aria-label]', () => {
    shellContext.setContext({
      breadcrumbs: [],
      primaryAction: {
        label: 'Continuar',
        disabled: true,
        loading: false,
        actionId: 'avanzarPaso',
        tooltip: 'Completa Dotación para continuar.',
      },
    });
    fixture.detectChanges();

    const cta = query<HTMLButtonElement>('.erp-shell-panel__cta');
    expect(cta?.getAttribute('title')).toBe('Completa Dotación para continuar.');
    expect(cta?.getAttribute('aria-label')).toBe('Completa Dotación para continuar.');
  });

  it('omite title/aria-label cuando primaryAction no tiene tooltip y dispara el handler', () => {
    const invoke = vi.spyOn(shellContext, 'invokePrimaryAction');
    shellContext.setContext({
      breadcrumbs: [],
      primaryAction: { label: 'Continuar', disabled: false, loading: false, actionId: 'avanzarPaso' },
    });
    fixture.detectChanges();

    const cta = query<HTMLButtonElement>('.erp-shell-panel__cta')!;
    expect(cta.getAttribute('title')).toBeNull();
    cta.click();
    expect(invoke).toHaveBeenCalled();
  });

  it('el botón cerrar oculta el panel', () => {
    expect(query('.erp-shell-panel--visible')).toBeTruthy();
    query<HTMLButtonElement>('.erp-shell-panel__close')!.click();
    fixture.detectChanges();
    expect(navUi.contextPanelVisible()).toBe(false);
    expect(query('.erp-shell-panel--visible')).toBeNull();
  });
});
