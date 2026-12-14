import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import {
  FICHA_EMPLEADO_TABS,
  type ClaveTabFichaEmpleado,
} from '../../../models/ficha-empleado-tabs.config';
import { EmpleadoExpedienteRailComponent } from './empleado-expediente-rail.component';

describe('empleado-expediente-rail (config)', () => {
  it('tabs config alimenta el rail', () => {
    expect(FICHA_EMPLEADO_TABS.length).toBe(7);
    expect(FICHA_EMPLEADO_TABS[0]?.id).toBe('general');
  });
});

describe('EmpleadoExpedienteRailComponent: teclado (A-5)', () => {
  function montar(): {
    fixture: ComponentFixture<EmpleadoExpedienteRailComponent>;
    pestanas: HTMLButtonElement[];
    emitidos: ClaveTabFichaEmpleado[];
  } {
    const fixture = TestBed.createComponent(EmpleadoExpedienteRailComponent);
    fixture.componentRef.setInput(
      'items',
      FICHA_EMPLEADO_TABS.map((tab, i) => ({
        clave: tab.id,
        etiqueta: tab.label,
        estado: 'listo',
        estaActivo: i === 0,
      })),
    );
    fixture.componentRef.setInput('totalBloques', FICHA_EMPLEADO_TABS.length);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    const emitidos: ClaveTabFichaEmpleado[] = [];
    fixture.componentInstance.seleccionarTab.subscribe((clave) => emitidos.push(clave));
    const host = fixture.nativeElement as HTMLElement;
    return { fixture, emitidos, pestanas: [...host.querySelectorAll('button')] };
  }

  const ultima = FICHA_EMPLEADO_TABS.length - 1;

  it.each([
    ['ArrowRight', 0, 1],
    ['ArrowRight', ultima, 0],
    ['ArrowLeft', 0, ultima],
    ['ArrowLeft', 2, 1],
    ['Home', 3, 0],
    ['End', 0, ultima],
  ])('%s desde la pestaña %i lleva a la %i y mueve el foco', (key, desde, hasta) => {
    const { pestanas, emitidos } = montar();
    pestanas[desde].focus();
    const evento = new KeyboardEvent('keydown', { key, cancelable: true });
    pestanas[desde].dispatchEvent(evento);

    expect(emitidos).toEqual([FICHA_EMPLEADO_TABS[hasta].id]);
    expect(document.activeElement).toBe(pestanas[hasta]);
    expect(evento.defaultPrevented).toBe(true);
  });

  it.each([
    ['Tab', false],
    ['ArrowLeft', true],
  ])('no intercepta %s (alt: %s)', (key, altKey) => {
    const { pestanas, emitidos } = montar();
    const evento = new KeyboardEvent('keydown', { key, altKey, cancelable: true });
    pestanas[0].dispatchEvent(evento);

    expect(emitidos).toEqual([]);
    expect(evento.defaultPrevented).toBe(false);
  });
});
