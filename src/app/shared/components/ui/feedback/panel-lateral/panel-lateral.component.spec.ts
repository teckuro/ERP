import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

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
