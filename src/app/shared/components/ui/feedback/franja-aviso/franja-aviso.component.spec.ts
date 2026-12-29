import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FranjaAvisoComponent } from './franja-aviso.component';

@Component({
  imports: [FranjaAvisoComponent],
  template: `<app-franja-aviso [claves]="claves()">Falta algo</app-franja-aviso>`,
})
class Anfitrion {
  readonly claves = signal<readonly string[]>([]);
}

describe('FranjaAvisoComponent', () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
  });

  async function crear(claves: readonly string[] = []) {
    const fixture = TestBed.createComponent(Anfitrion);
    fixture.componentInstance.claves.set(claves);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    return {
      fixture,
      texto: () => el.textContent?.trim(),
      cerrar: async () => {
        el.querySelector<HTMLButtonElement>('button[aria-label="Cerrar aviso"]')!.click();
        await fixture.whenStable();
      },
    };
  }

  it('se quita con la X y, sin claves, vuelve la próxima vez', async () => {
    const aviso = await crear();
    expect(aviso.texto()).toBe('Falta algo');
    await aviso.cerrar();
    expect(aviso.texto()).toBe('');
    expect((await crear()).texto()).toBe('Falta algo');
  });

  it('con claves sigue cerrado al volver y con menos pendientes', async () => {
    await (await crear(['a', 'b'])).cerrar();
    expect((await crear(['a', 'b'])).texto()).toBe('');
    expect((await crear(['a'])).texto()).toBe('');
  });

  it('reaparece cuando hay un pendiente nuevo', async () => {
    const aviso = await crear(['a']);
    await aviso.cerrar();
    aviso.fixture.componentInstance.claves.set(['a', 'c']);
    await aviso.fixture.whenStable();
    expect(aviso.texto()).toBe('Falta algo');
  });

  it('con lo guardado mal formado se muestra', async () => {
    sessionStorage.setItem('angular-erp-avisos-cerrados', '{no');
    expect((await crear(['a'])).texto()).toBe('Falta algo');
  });

  it('sin almacenamiento igual se cierra', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('lleno');
    });
    const aviso = await crear(['sin-almacen']);
    await aviso.cerrar();
    expect(aviso.texto()).toBe('');
  });
});
