import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideErpPermisosStub } from '../../../../core/auth/testing/erp-permisos.stub';
import { UsoEmpresaStore } from '../../../../core/empresa-uso/uso-empresa.store';
import { UsoEmpresaRepository } from '../../data-access/uso-empresa.repository';
import { PreguntasEmpresaContainer } from './preguntas-empresa-container';

@Component({ template: '' })
class Vacia {}

describe('PreguntasEmpresaContainer', () => {
  let fixture: ComponentFixture<PreguntasEmpresaContainer>;
  const repository = { leer: vi.fn(), guardar: vi.fn() };
  const usuario = signal<{ id: string; app_metadata?: Record<string, unknown> } | null>(null);
  const elemento = () => fixture.nativeElement as HTMLElement;
  const panel = () => elemento().querySelector('app-ventana-centrada');
  const store = () => TestBed.inject(UsoEmpresaStore);
  const esperar = async () => {
    await new Promise((listo) => setTimeout(listo));
    fixture.detectChanges();
  };
  const boton = (texto: string) =>
    [...elemento().querySelectorAll('button')].find((b) => b.textContent?.trim() === texto)!;

  beforeEach(() => {
    sessionStorage.clear();
    vi.resetAllMocks();
    usuario.set({ id: 'a' });
    repository.leer.mockResolvedValue(null);
    repository.guardar.mockResolvedValue(undefined);
  });
  afterEach(() => sessionStorage.clear());

  async function crear(opciones: { soloConsulta?: boolean; url?: string } = {}) {
    TestBed.configureTestingModule({
      providers: [
        provideErpPermisosStub(opciones),
        provideRouter([
          { path: '', pathMatch: 'full', component: Vacia },
          { path: 'pagos', component: Vacia },
        ]),
        { provide: AuthService, useValue: { currentUser: usuario } },
        { provide: UsoEmpresaRepository, useValue: repository },
      ],
    });
    await TestBed.inject(Router).navigateByUrl(opciones.url ?? '/');
    fixture = TestBed.createComponent(PreguntasEmpresaContainer);
    fixture.detectChanges();
    await esperar();
  }

  it('pregunta la primera vez, al entrar al Resumen', async () => {
    await crear();
    expect(panel()?.textContent).toContain('Qué usa su empresa');
    expect(elemento().querySelectorAll('[role="radiogroup"]')).toHaveLength(6);
  });

  it('en otra pantalla no interrumpe', async () => {
    await crear({ url: '/pagos' });
    expect(panel()).toBeNull();
  });

  it('no pregunta a quien no puede responder', async () => {
    await crear({ soloConsulta: true });
    expect(panel()).toBeNull();
    store().pedido.set(true);
    await esperar();
    expect(boton('Guardar')).toBeUndefined();
    expect(boton('Cerrar')).toBeTruthy();
  });

  it('en la demo de un cliente pregunta aunque no edite Parámetros', async () => {
    usuario.set({ id: 'a', app_metadata: { demo_vence: '2027-01-14T12:00:00Z' } });
    await crear({ soloConsulta: true });
    expect(panel()).toBeTruthy();
    expect(boton('Guardar')).toBeTruthy();
    await fixture.componentInstance.guardar({ honorarios: false });
    expect(repository.guardar).toHaveBeenCalledExactlyOnceWith({ honorarios: false });
  });

  it('no pregunta si ya respondió ni si no se pudo leer', async () => {
    repository.leer.mockResolvedValue({});
    await crear();
    expect(panel()).toBeNull();
  });

  it('si falla la lectura, no pregunta ni oculta nada', async () => {
    repository.leer.mockRejectedValue(new Error('red'));
    await crear();
    expect(panel()).toBeNull();
    expect(store().oculta('honorarios')).toBe(false);
  });

  it('guarda solo lo respondido y desde ahí oculta', async () => {
    await crear();
    fixture.nativeElement
      .querySelectorAll('input[name="honorarios"]')[1]
      .dispatchEvent(new Event('change'));
    boton('Guardar').click();
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
    await esperar();
    expect(repository.guardar).toHaveBeenCalledExactlyOnceWith({ honorarios: false });
    expect(panel()).toBeNull();
    expect(store().oculta('honorarios')).toBe(true);
  });

  it('si no se puede guardar, el panel sigue abierto con el motivo', async () => {
    repository.guardar.mockRejectedValue(new Error('No tiene permiso.'));
    await crear();
    await fixture.componentInstance.guardar({ honorarios: false });
    await esperar();
    expect(panel()?.querySelector('[role="alert"]')?.textContent).toBeTruthy();
    expect(store().oculta('honorarios')).toBe(false);
  });

  it('«Responder después» no vuelve a preguntar en esta visita, pero se puede abrir', async () => {
    await crear();
    boton('Responder después').click();
    await esperar();
    expect(panel()).toBeNull();
    store().pedido.set(true);
    await esperar();
    expect(panel()).toBeTruthy();
  });

  it('no hereda las respuestas de la empresa anterior', async () => {
    repository.leer.mockResolvedValue({ honorarios: false });
    await crear();
    expect(store().oculta('honorarios')).toBe(true);
    repository.leer.mockRejectedValue(new Error('red'));
    usuario.set({ id: 'b' });
    fixture.detectChanges();
    await esperar();
    expect(store().oculta('honorarios')).toBe(false);
  });
});
