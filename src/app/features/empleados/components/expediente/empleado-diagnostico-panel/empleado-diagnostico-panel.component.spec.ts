import { ComponentFixture, TestBed } from '@angular/core/testing';

import type { FaltanteFichaEmpleado, FichaEstadoPanelVm } from '../../../models/ficha-empleado.vm';
import { EmpleadoDiagnosticoPanelComponent } from './empleado-diagnostico-panel.component';

const FALTANTES = [
  { claveBloque: 'salud', etiquetaBloque: 'Previsión y salud', mensaje: 'Seleccione la AFP.' },
  { claveBloque: 'pago', etiquetaBloque: 'Pago', mensaje: 'Seleccione el banco.' },
] as unknown as FaltanteFichaEmpleado[];

describe('EmpleadoDiagnosticoPanelComponent', () => {
  let fixture: ComponentFixture<EmpleadoDiagnosticoPanelComponent>;

  function montar(faltantes: FaltanteFichaEmpleado[]): HTMLElement {
    fixture = TestBed.createComponent(EmpleadoDiagnosticoPanelComponent);
    fixture.componentRef.setInput('estado', {
      faltantes,
      porcentajeAvance: 60,
      bloquesOperativosCompletos: 3,
      totalBloquesOperativos: 5,
      remuneracionesLabel: 'No apta',
      motivoPrincipal: 'Faltan datos de pago.',
      mostrarAccion: false,
    } as unknown as FichaEstadoPanelVm);
    fixture.componentRef.setInput('progressStyle', { width: '60%' });
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const boton = (el: HTMLElement): HTMLButtonElement =>
    el.querySelector<HTMLButtonElement>('.employee-record-status__alternar')!;

  it.each([
    [0, 'Ver detalle'],
    [1, 'Ver 1 pendiente'],
    [2, 'Ver 2 pendientes'],
  ])('con %i pendientes el botón dice «%s»', (cantidad, texto) => {
    expect(boton(montar(FALTANTES.slice(0, cantidad))).textContent?.trim()).toBe(texto);
  });

  it('despliega y contrae el detalle, e informa el estado con aria-expanded', () => {
    const el = montar(FALTANTES);
    expect(boton(el).getAttribute('aria-expanded')).toBe('false');

    boton(el).click();
    fixture.detectChanges();
    expect(boton(el).getAttribute('aria-expanded')).toBe('true');
    expect(boton(el).textContent?.trim()).toBe('Ocultar detalle');
    expect(el.querySelector('.employee-record-status--expandido')).not.toBeNull();

    boton(el).click();
    fixture.detectChanges();
    expect(boton(el).getAttribute('aria-expanded')).toBe('false');
  });

  it('al elegir un pendiente lo emite y contrae el detalle', () => {
    const el = montar(FALTANTES);
    const emitidos: FaltanteFichaEmpleado[] = [];
    fixture.componentInstance.navegarFaltante.subscribe((f) => emitidos.push(f));
    boton(el).click();
    fixture.detectChanges();

    el.querySelector<HTMLButtonElement>('.employee-record-status__issue')!.click();
    fixture.detectChanges();

    expect(emitidos).toEqual([FALTANTES[0]]);
    expect(boton(el).getAttribute('aria-expanded')).toBe('false');
  });
});
