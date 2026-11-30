import { Component, HostListener } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';

import { SearchSelectComponent, type SearchSelectValue } from './search-select.component';

@Component({
  standalone: true,
  imports: [SearchSelectComponent],
  template: `
    <label for="cargo">Cargo</label>
    <app-search-select id="cargo" [options]="opciones" (valueChange)="alCambiar($event)" />
    <input id="siguiente" />
  `,
})
class HostComponent {
  opciones = [
    { value: 1, label: 'Analista' },
    { value: 2, label: 'Contador' },
  ];
  valor: SearchSelectValue = null;
  saltarAlSiguiente = false;
  escapesRecibidos = 0;

  alCambiar(valor: SearchSelectValue): void {
    this.valor = valor;
    if (this.saltarAlSiguiente) {
      document.querySelector<HTMLInputElement>('#siguiente')!.focus();
    }
  }

  /** Como un modal que se cierra con Escape. */
  @HostListener('document:keydown.escape')
  alEscape(): void {
    this.escapesRecibidos++;
  }
}

describe('SearchSelectComponent teclado', () => {
  let fixture: ComponentFixture<HostComponent>;
  let el: HTMLElement;
  let select: SearchSelectComponent;

  const disparador = (): HTMLButtonElement => el.querySelector('button.select-field')!;
  const busqueda = (): HTMLInputElement => document.querySelector('.select-panel input')!;
  const tecla = (destino: HTMLElement, key: string): KeyboardEvent => {
    const evento = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    destino.dispatchEvent(evento);
    return evento;
  };

  async function abrirConTeclado(): Promise<void> {
    disparador().focus();
    tecla(disparador(), 'ArrowDown');
    fixture.detectChanges();
    await fixture.whenStable();
    busqueda().focus();
  }

  beforeEach(async () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    el = fixture.nativeElement;
    document.body.appendChild(el);
    fixture.detectChanges();
    await fixture.whenStable();
    select = fixture.debugElement.query((d) => d.name === 'app-search-select').componentInstance;
  });

  afterEach(() => {
    fixture.destroy();
    el.remove();
    vi.unstubAllGlobals();
  });

  it('al elegir con Enter el foco vuelve al campo', async () => {
    await abrirConTeclado();
    tecla(busqueda(), 'Enter');
    expect(fixture.componentInstance.valor).toBe(1);
    expect(select.open).toBe(false);
    expect(document.activeElement).toBe(disparador());
  });

  it('al elegir con el mouse el foco vuelve al campo', async () => {
    await abrirConTeclado();
    const opcion = document.querySelectorAll<HTMLButtonElement>('.select-option')[1];
    opcion.focus();
    opcion.click();
    expect(fixture.componentInstance.valor).toBe(2);
    expect(document.activeElement).toBe(disparador());
  });

  it('no quita el foco si quien recibe el cambio lo movió a otro campo', async () => {
    fixture.componentInstance.saltarAlSiguiente = true;
    await abrirConTeclado();
    tecla(busqueda(), 'Enter');
    expect(document.activeElement?.id).toBe('siguiente');
  });

  it('Escape en la búsqueda cierra solo la lista y devuelve el foco', async () => {
    await abrirConTeclado();
    tecla(busqueda(), 'Escape');
    expect(select.open).toBe(false);
    expect(document.activeElement).toBe(disparador());
    expect(fixture.componentInstance.escapesRecibidos).toBe(0);
  });

  it('Escape en el disparador cierra la lista abierta; cerrada, deja pasar la tecla', async () => {
    await abrirConTeclado();
    disparador().focus();
    tecla(disparador(), 'Escape');
    expect(select.open).toBe(false);
    expect(fixture.componentInstance.escapesRecibidos).toBe(0);

    tecla(disparador(), 'Escape');
    expect(fixture.componentInstance.escapesRecibidos).toBe(1);
  });

  it('Tab cierra la lista y parte desde el campo, sin cancelar el salto', async () => {
    await abrirConTeclado();
    const evento = tecla(busqueda(), 'Tab');
    expect(select.open).toBe(false);
    expect(document.activeElement).toBe(disparador());
    expect(evento.defaultPrevented).toBe(false);
    /* Si la lista siguiera en el DOM, el navegador saltaría dentro de ella. */
    expect(document.querySelector('.select-panel')).toBeNull();
  });

  it('Tab en el campo con la lista abierta también la quita al instante', async () => {
    await abrirConTeclado();
    disparador().focus();
    tecla(disparador(), 'Tab');
    expect(document.querySelector('.select-panel')).toBeNull();
    expect(document.activeElement).toBe(disparador());
  });
});
