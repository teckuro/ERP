import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { NominaMensualV2PasoDetalleComponent } from './nomina-mensual-v2-paso-detalle.component';

@Component({
  imports: [NominaMensualV2PasoDetalleComponent],
  template: `
    <button type="button" id="origen">Ver detalle</button>
    @if (abierto()) {
      <app-nomina-paso-detalle titulo="Ana Pérez" (cerrar)="abierto.set(false)">
        Contenido
      </app-nomina-paso-detalle>
    }
  `,
})
class AnfitrionComponent {
  readonly abierto = signal(false);
}

describe('NominaMensualV2PasoDetalleComponent', () => {
  it('toma el foco al abrir, cierra con Escape y devuelve el foco', async () => {
    const fixture = TestBed.createComponent(AnfitrionComponent);
    const raiz = fixture.nativeElement as HTMLElement;
    document.body.appendChild(raiz);
    await fixture.whenStable();
    const origen = raiz.querySelector<HTMLButtonElement>('#origen')!;
    origen.focus();

    fixture.componentInstance.abierto.set(true);
    await fixture.whenStable();
    const panel = raiz.querySelector('aside')!;
    expect(document.activeElement).toBe(panel);

    panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();

    expect(raiz.querySelector('aside')).toBeNull();
    await vi.waitFor(() => expect(document.activeElement).toBe(origen));
  });
});
