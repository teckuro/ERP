import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CambiosSinGuardarService } from '../../../../../core/cambios-sin-guardar/cambios-sin-guardar.service';
import { PanelLateralComponent } from './panel-lateral.component';

@Component({
  imports: [PanelLateralComponent],
  template: `
    <button type="button" id="origen">Abrir</button>
    @if (abierto()) {
      <app-panel-lateral
        titulo="Pendientes"
        subtitulo="2 pasos"
        [amplio]="amplio()"
        [conVolver]="conVolver()"
        [conCambios]="conCambios()"
        [ocupado]="ocupado()"
        (volver)="volvio.set(true)"
        (cerrar)="abierto.set(false)"
      >
        <p>Contenido</p>
        <button pie type="button">Ir</button>
      </app-panel-lateral>
    }
  `,
})
class AnfitrionComponent {
  readonly abierto = signal(false);
  readonly amplio = signal(false);
  readonly conVolver = signal(false);
  readonly volvio = signal(false);
  readonly conCambios = signal(false);
  readonly ocupado = signal(false);
}

describe('PanelLateralComponent', () => {
  let fixture: ComponentFixture<AnfitrionComponent>;
  const host = () => fixture.nativeElement as HTMLElement;
  const panel = () => host().querySelector<HTMLElement>('[role="dialog"]');

  beforeEach(() => {
    fixture = TestBed.createComponent(AnfitrionComponent);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    host().querySelector<HTMLElement>('#origen')?.focus();
    fixture.componentInstance.abierto.set(true);
    fixture.detectChanges();
  });

  afterEach(() => fixture.nativeElement.remove());

  it('se nombra con su título, toma el foco y separa contenido y botones', () => {
    const titulo = host().querySelector(`#${panel()?.getAttribute('aria-labelledby')}`);
    expect(titulo?.textContent).toBe('Pendientes');
    expect(document.activeElement).toBe(panel());
    expect(host().querySelector('.panel-lateral__cuerpo')?.textContent).toContain('Contenido');
    expect(host().querySelector('.panel-lateral__pie')?.textContent).toContain('Ir');
  });

  it.each([
    ['la X', () => host().querySelector<HTMLElement>('.panel-lateral__x')?.click()],
    ['el fondo', () => host().querySelector<HTMLElement>('.panel-lateral__fondo')?.click()],
    ['Escape', () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))],
  ])('se cierra con %s y devuelve el foco', (_, cerrar) => {
    cerrar();
    fixture.detectChanges();

    expect(panel()).toBeNull();
    expect((document.activeElement as HTMLElement).id).toBe('origen');
  });

  describe('con cambios sin guardar', () => {
    const cambios = () => TestBed.inject(CambiosSinGuardarService);
    beforeEach(() => {
      fixture.componentInstance.conCambios.set(true);
      fixture.componentInstance.conVolver.set(true);
      fixture.detectChanges();
    });

    it.each([
      ['la X', () => host().querySelector<HTMLElement>('[aria-label="Cerrar"]')?.click()],
      ['el fondo', () => host().querySelector<HTMLElement>('.panel-lateral__fondo')?.click()],
      ['Escape', () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))],
    ])('%s pregunta; seguir lo deja abierto y descartar lo cierra', (_, cerrar) => {
      cerrar();
      cambios().seguirEditando();
      fixture.detectChanges();
      expect(panel()).not.toBeNull();

      cerrar();
      expect(cambios().pregunta()).not.toBeNull();
      cambios().descartar();
      fixture.detectChanges();
      expect(panel()).toBeNull();
      expect(cambios().hayCambios()).toBe(false);
    });

    it('volver también pregunta', () => {
      host().querySelector<HTMLElement>('[aria-label="Volver"]')?.click();
      expect(fixture.componentInstance.volvio()).toBe(false);
      cambios().descartar();
      expect(fixture.componentInstance.volvio()).toBe(true);
    });

    it('mientras guarda no cierra ni pregunta', () => {
      fixture.componentInstance.ocupado.set(true);
      fixture.detectChanges();
      host().querySelector<HTMLElement>('.panel-lateral__fondo')?.click();
      expect(cambios().pregunta()).toBeNull();
      expect(panel()).not.toBeNull();
    });
  });

  it('la flecha aparece solo si hay a dónde volver y no cierra el panel', () => {
    const flecha = () => host().querySelector<HTMLElement>('[aria-label="Volver"]');
    expect(flecha()).toBeNull();
    fixture.componentInstance.conVolver.set(true);
    fixture.detectChanges();
    flecha()?.click();

    expect(fixture.componentInstance.volvio()).toBe(true);
    expect(panel()).not.toBeNull();
  });

  it('con una ventana de confirmación encima, Escape no cierra el panel', () => {
    const ventana = document.createElement('div');
    ventana.setAttribute('aria-modal', 'true');
    ventana.innerHTML = '<button type="button">Confirmar</button>';
    document.body.appendChild(ventana);
    ventana.querySelector('button')?.focus();

    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    fixture.detectChanges();
    ventana.remove();

    expect(panel()).not.toBeNull();
  });

  it('se ensancha a pedido sin volver a abrirse', () => {
    const antes = panel();
    expect(antes?.classList).not.toContain('panel-lateral--amplio');
    fixture.componentInstance.amplio.set(true);
    fixture.detectChanges();
    expect(panel()).toBe(antes);
    expect(antes?.classList).toContain('panel-lateral--amplio');
  });
});
