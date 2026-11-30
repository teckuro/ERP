import { Component } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';

import { MessageBoxComponent } from './message-box.component';

@Component({
  standalone: true,
  imports: [MessageBoxComponent],
  template: `
    <button id="fondo">Fondo</button>
    @if (primero) {
      <app-message-box
        class="primero"
        mode="modal"
        title="Cerrar nómina"
        primaryLabel="Cerrar nómina"
        secondaryLabel="Volver"
        [disableClose]="sinSalida"
      />
    }
    @if (segundo) {
      <app-message-box class="segundo" mode="modal" title="Confirmar" primaryLabel="Confirmar" secondaryLabel="Volver" />
    }
    @if (cargando) {
      <app-message-box class="cargando" mode="modal" variant="loading" title="Procesando" [disableClose]="true" />
    }
    @if (enLinea) {
      <app-message-box class="en-linea" mode="inline" message="Aviso" primaryLabel="Reintentar" />
    }
  `,
})
class HostComponent {
  primero = false;
  segundo = false;
  cargando = false;
  enLinea = false;
  sinSalida = false;
}

describe('MessageBoxComponent foco', () => {
  let fixture: ComponentFixture<HostComponent>;
  let el: HTMLElement;

  const fondo = (): HTMLButtonElement => el.querySelector('#fondo')!;
  const botones = (clase: string): HTMLButtonElement[] => [
    ...el.querySelectorAll<HTMLButtonElement>(`.${clase} button:not([disabled])`),
  ];

  function tab(shiftKey = false): KeyboardEvent {
    const evento = new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true });
    (document.activeElement ?? document.body).dispatchEvent(evento);
    return evento;
  }

  async function mostrar(cambios: Partial<HostComponent>): Promise<void> {
    Object.assign(fixture.componentInstance, cambios);
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    await Promise.resolve();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    el = fixture.nativeElement;
    document.body.appendChild(el);
    fixture.detectChanges();
    fondo().focus();
  });

  afterEach(() => {
    fixture.destroy();
    el.remove();
  });

  it('Tab en el último botón vuelve al primero, y Shift+Tab al revés', async () => {
    await mostrar({ primero: true });
    const lista = botones('primero');
    expect(lista.length).toBeGreaterThan(1);

    lista[lista.length - 1].focus();
    expect(tab().defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(lista[0]);

    expect(tab(true).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(lista[lista.length - 1]);
  });

  it('entre botones deja actuar al navegador', async () => {
    await mostrar({ primero: true });
    botones('primero')[0].focus();
    expect(tab().defaultPrevented).toBe(false);
  });

  it('si el foco quedó fuera, Tab lo trae al modal', async () => {
    await mostrar({ primero: true });
    fondo().focus();
    tab();
    expect(document.activeElement).toBe(botones('primero')[0]);
  });

  it('con dos modales solo retiene el último abierto', async () => {
    await mostrar({ primero: true });
    await mostrar({ segundo: true });
    const arriba = botones('segundo');
    arriba[arriba.length - 1].focus();
    tab();
    expect(document.activeElement).toBe(arriba[0]);

    await mostrar({ segundo: false });
    const abajo = botones('primero');
    abajo[abajo.length - 1].focus();
    tab();
    expect(document.activeElement).toBe(abajo[0]);
  });

  it('sin botones, el foco va al panel y Tab no sale', async () => {
    await mostrar({ cargando: true });
    expect(document.activeElement).toBe(el.querySelector('.cargando [role="dialog"]'));
    expect(tab().defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(el.querySelector('.cargando [role="dialog"]'));
  });

  it('en línea no retiene el foco', async () => {
    await mostrar({ enLinea: true });
    botones('en-linea')[0].focus();
    expect(tab().defaultPrevented).toBe(false);
  });

  it('al cerrarse devuelve el foco y deja de retenerlo', async () => {
    await mostrar({ primero: true });
    await mostrar({ primero: false });
    expect(document.activeElement).toBe(fondo());
    expect(tab().defaultPrevented).toBe(false);
  });
});
