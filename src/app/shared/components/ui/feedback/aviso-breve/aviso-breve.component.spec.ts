import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { AvisoBreveComponent } from './aviso-breve.component';

@Component({
  imports: [AvisoBreveComponent],
  template: `<app-aviso-breve [texto]="texto()" (cerrar)="texto.set('')" />`,
})
class AnfitrionComponent {
  readonly texto = signal('');
}

describe('AvisoBreveComponent', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('anuncia el texto y se va solo a los 5 segundos', () => {
    const fixture = TestBed.createComponent(AnfitrionComponent);
    const zona = () => (fixture.nativeElement as HTMLElement).querySelector('[role="status"]');
    fixture.detectChanges();
    expect(zona()?.textContent?.trim()).toBe('');

    fixture.componentInstance.texto.set('Movimiento registrado');
    fixture.detectChanges();
    expect(zona()?.textContent).toContain('Movimiento registrado');

    vi.advanceTimersByTime(4999);
    fixture.detectChanges();
    expect(zona()?.textContent).toContain('Movimiento registrado');
    vi.advanceTimersByTime(1);
    fixture.detectChanges();
    expect(zona()?.textContent?.trim()).toBe('');
  });
});
