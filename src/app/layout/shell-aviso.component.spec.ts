import { TestBed } from '@angular/core/testing';
import { Printer } from 'lucide-angular';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ShellAvisoBotonComponent } from './shell-aviso-boton.component';
import { ShellAvisoFranjaComponent } from './shell-aviso-franja.component';
import { ShellPageContextService, type ShellAviso } from './shell-page-context.service';

const aviso = (extra: Partial<ShellAviso> = {}): ShellAviso => ({
  contexto: 'Diciembre 2026, en revisión',
  titulo: '2 incidencias críticas impiden cerrar la nómina',
  cantidad: 2,
  ...extra,
});

describe('avisos de la cabecera', () => {
  let contexto: ShellPageContextService;

  beforeEach(() => {
    localStorage.clear();
    contexto = TestBed.inject(ShellPageContextService);
  });

  const publicar = (valor: ShellAviso | null | undefined) =>
    contexto.setContext({ breadcrumbs: [], aviso: valor });

  function crearCampana() {
    const fixture = TestBed.createComponent(ShellAvisoBotonComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return {
      fixture,
      el,
      boton: () => el.querySelector<HTMLButtonElement>('.aviso-btn'),
      panel: () => el.querySelector<HTMLElement>('.aviso-panel'),
    };
  }

  it('la campana no aparece si la pantalla no publica avisos', () => {
    publicar(undefined);
    expect(crearCampana().boton()).toBeNull();
  });

  it('sin pendientes lo dice y no muestra número', () => {
    publicar(null);
    const { fixture, boton, panel } = crearCampana();
    expect(boton()!.getAttribute('aria-label')).toBe('Sin avisos');
    expect(boton()!.textContent?.trim()).toBe('');
    boton()!.click();
    fixture.detectChanges();
    expect(panel()!.textContent).toContain('No hay nada pendiente');
  });

  it('muestra el número, abre el aviso, ejecuta su acción y se cierra', () => {
    const ejecutar = vi.fn();
    publicar(aviso({ accion: { label: 'Continuar nómina', ejecutar } }));
    const { fixture, el, boton, panel } = crearCampana();
    expect(boton()!.textContent?.trim()).toBe('2');

    boton()!.click();
    fixture.detectChanges();
    expect(panel()!.textContent).toContain('2 incidencias críticas');
    el.querySelector<HTMLButtonElement>('.aviso-panel__accion')!.click();
    fixture.detectChanges();
    expect(ejecutar).toHaveBeenCalledOnce();
    expect(panel()).toBeNull();
  });

  it('se cierra con la X y con Escape', () => {
    publicar(aviso());
    const { fixture, el, boton, panel } = crearCampana();
    const abrir = () => {
      boton()!.click();
      fixture.detectChanges();
      expect(panel()).not.toBeNull();
    };
    abrir();
    el.querySelector<HTMLButtonElement>('.aviso-panel__x')!.click();
    fixture.detectChanges();
    expect(panel()).toBeNull();

    abrir();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(panel()).toBeNull();
  });

  it('la franja móvil muestra el aviso y dónde va el mes; sin aviso no ocupa espacio', () => {
    publicar(
      aviso({
        pasos: [
          { label: 'Parámetros', estado: 'listo' },
          { label: 'Nómina', estado: 'actual' },
          { label: 'Cierre', estado: 'pendiente' },
        ],
      }),
    );
    const fixture = TestBed.createComponent(ShellAvisoFranjaComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('.franja__paso')).toHaveLength(3);
    expect(el.textContent).toContain('Paso actual: Nómina');

    publicar(null);
    fixture.detectChanges();
    expect(el.querySelector('.franja')).toBeNull();
  });

  it('con las acciones en la franja, muestra la acción principal y los íconos aunque no haya aviso', () => {
    const ver = vi.fn();
    const principal = vi.fn();
    contexto.setContext({
      breadcrumbs: [],
      pageTitle: 'Diciembre 2026',
      nota: 'Calculada',
      aviso: null,
      accionesEnFranja: true,
      iconos: [{ id: 'detalle', label: 'Ver detalle', icono: Printer, ejecutar: ver }],
      primaryAction: { label: 'Validar nómina', actionId: 'validar' },
    });
    contexto.registerPrimaryActionHandler(principal);
    const fixture = TestBed.createComponent(ShellAvisoFranjaComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Diciembre 2026');
    expect(el.textContent).toContain('Calculada');
    el.querySelector<HTMLButtonElement>('[data-testid="franja-accion"]')!.click();
    el.querySelector<HTMLButtonElement>('[title="Ver detalle"]')!.click();
    expect(principal).toHaveBeenCalledOnce();
    expect(ver).toHaveBeenCalledOnce();
  });

  it('la franja móvil no repite el mes que ya está sobre el aviso', () => {
    const mes = { etiqueta: 'Diciembre 2026', anterior: null, siguiente: null };
    const texto = () =>
      (fixture.nativeElement as HTMLElement).querySelector('.franja__contexto')?.textContent;
    contexto.setContext({ breadcrumbs: [], mes, aviso: aviso() });
    const fixture = TestBed.createComponent(ShellAvisoFranjaComponent);
    fixture.detectChanges();
    expect(texto()).toBe('En revisión');

    contexto.setContext({ breadcrumbs: [], mes, aviso: aviso({ contexto: 'Diciembre 2026' }) });
    fixture.detectChanges();
    expect(texto()).toBeUndefined();
  });

  it('la franja móvil cambia de mes y muestra los íconos aunque no haya aviso', () => {
    const anterior = vi.fn();
    const ejecutar = vi.fn();
    contexto.setContext({
      breadcrumbs: [],
      mes: { etiqueta: 'Noviembre 2026', anterior, siguiente: null },
      iconos: [{ id: 'imprimir', label: 'Imprimir todas', icono: Printer, ejecutar }],
    });
    const fixture = TestBed.createComponent(ShellAvisoFranjaComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const boton = (titulo: string) => el.querySelector<HTMLButtonElement>(`[title="${titulo}"]`)!;

    expect(el.textContent).toContain('Noviembre 2026');
    expect(boton('Mes siguiente').disabled).toBe(true);
    boton('Mes anterior').click();
    boton('Imprimir todas').click();
    expect(anterior).toHaveBeenCalledOnce();
    expect(ejecutar).toHaveBeenCalledOnce();
  });
});
