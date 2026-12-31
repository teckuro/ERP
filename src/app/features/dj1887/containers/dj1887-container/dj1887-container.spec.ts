import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideErpPermisosStub } from '../../../../core/auth/testing/erp-permisos.stub';
import { LecturaEnTurno } from '../../../../core/services/lectura-en-turno';
import { ShellPageContextService } from '../../../../layout/shell-page-context.service';
import { Dj1887Service } from '../../services/dj1887.service';
import { crearDeclaracion, crearLiquidacion } from '../../testing/dj1887.fixtures';
import { Dj1887Container } from './dj1887-container';

describe('Dj1887Container', () => {
  let preparar: ReturnType<typeof vi.fn>;
  let parametros: BehaviorSubject<Record<string, string>>;
  let fixture: ComponentFixture<Dj1887Container>;

  async function abrir(soloConsulta = false): Promise<HTMLElement> {
    TestBed.configureTestingModule({
      providers: [
        LecturaEnTurno,
        provideRouter([]),
        provideErpPermisosStub({ soloConsulta }),
        { provide: ActivatedRoute, useValue: { queryParams: parametros } },
        { provide: Dj1887Service, useValue: { preparar } },
      ],
    });
    fixture = TestBed.createComponent(Dj1887Container);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  const contexto = () => TestBed.inject(ShellPageContextService).context();
  const boton = (el: HTMLElement) =>
    el.querySelector<HTMLButtonElement>('[data-testid="descargar-dj1887"]');

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-28T12:00:00') });
    parametros = new BehaviorSubject<Record<string, string>>({});
    preparar = vi.fn().mockResolvedValue(crearDeclaracion());
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('prepara el año por declarar y muestra el plazo', async () => {
    await abrir();
    expect(preparar.mock.calls[0][0]).toMatchObject({ anio: 2026 });
    expect(fixture.componentInstance.filas()).toHaveLength(1);
    expect(contexto().aviso?.contexto).toBe('Vence el 29 de marzo de 2027');
    expect(contexto().mes?.etiqueta).toBe('Año 2026');
  });

  it('desde los totales descarga el archivo, también con perfil de consulta', async () => {
    const crearUrl = vi.fn(() => 'blob:x');
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: crearUrl, revokeObjectURL: vi.fn() }),
    );
    const clic = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const el = await abrir(true);
    contexto().aviso?.accion?.ejecutar();
    await fixture.whenStable();

    boton(el)!.click();
    await fixture.whenStable();

    expect(crearUrl).toHaveBeenCalledOnce();
    expect(clic).toHaveBeenCalledOnce();
    expect(fixture.componentInstance.avisoBreve()).toBe('Archivo descargado');
  });

  it('con alguien por corregir no se descarga y el aviso lleva a esa persona', async () => {
    preparar.mockResolvedValue(crearDeclaracion([crearLiquidacion({ totalHaberes: 1 })]));
    const el = await abrir();
    contexto().aviso?.accion?.ejecutar();
    await fixture.whenStable();
    expect(el.textContent).toContain('Una liquidación no cuadra con su detalle');
    expect(el.querySelector('a.enlace')?.getAttribute('href')).toBe('/empleados/1');

    fixture.componentInstance.panel.set('totales');
    await fixture.whenStable();
    expect(boton(el)!.disabled).toBe(true);
    expect(el.textContent).toContain('1 persona por corregir');
  });

  it('un año sin datos del SII no consulta y lo explica', async () => {
    parametros.next({ anio: '2025' });
    await abrir();
    expect(preparar).not.toHaveBeenCalled();
    expect(fixture.componentInstance.cargando()).toBe(false);
    expect(fixture.componentInstance.vacio().titulo).toContain('no está disponible');
  });

  it('el error se muestra traducido y se puede reintentar', async () => {
    preparar.mockRejectedValueOnce({ code: '42501', message: 'permission denied' });
    await abrir();
    expect(fixture.componentInstance.errorCarga()).toBeTruthy();
    expect(fixture.componentInstance.errorCarga()).not.toContain('permission denied');

    await fixture.componentInstance.cargar();
    expect(fixture.componentInstance.errorCarga()).toBe('');
    expect(fixture.componentInstance.filas()).toHaveLength(1);
  });

  it('entrar y salir rápido de la pestaña no acumula lecturas', async () => {
    let responder!: (valor: unknown) => void;
    preparar.mockReturnValueOnce(new Promise((ok) => (responder = ok)));
    await abrir();
    for (let vez = 0; vez < 4; vez++) {
      fixture.destroy();
      fixture = TestBed.createComponent(Dj1887Container);
      await fixture.whenStable();
    }
    expect(preparar).toHaveBeenCalledOnce();
    expect(fixture.componentInstance.cargando()).toBe(true);

    responder(crearDeclaracion());
    await vi.waitFor(() => expect(fixture.componentInstance.cargando()).toBe(false));
    expect(preparar).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.filas()).toHaveLength(1);
  });

  it('descarta la respuesta de un año que ya no se ve', async () => {
    let responder!: (valor: unknown) => void;
    preparar.mockReturnValueOnce(new Promise((ok) => (responder = ok)));
    await abrir();
    parametros.next({ anio: '2025' });
    await fixture.whenStable();
    responder(crearDeclaracion());
    await Promise.resolve();
    expect(fixture.componentInstance.declaracion()).toBeNull();
  });
});
