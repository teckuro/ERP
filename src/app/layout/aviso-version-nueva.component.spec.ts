import { Component, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, RouterOutlet } from '@angular/router';

import { CambiosSinGuardarService } from '../core/cambios-sin-guardar/cambios-sin-guardar.service';
import { VersionNuevaService } from '../core/version-nueva/version-nueva.service';
import { AvisoVersionNuevaComponent } from './aviso-version-nueva.component';

const escrito = signal(false);

@Component({ template: 'formulario' })
class FormularioComponent {
  constructor() {
    inject(CambiosSinGuardarService).registrar(escrito);
  }
}

@Component({
  imports: [AvisoVersionNuevaComponent, RouterOutlet],
  template: `<router-outlet /><app-aviso-version-nueva />`,
})
class MarcoComponent {}

const FALLA = 'Failed to fetch dynamically imported module: https://erp.test/chunk-VIEJO.js';
const NUEVA = '<script src="main-NUEVO.js" type="module"></script>';

describe('Aviso de versión nueva', () => {
  let publicada: () => Promise<Response>;
  let arranque: HTMLScriptElement;
  let irA: ReturnType<typeof vi.fn>;

  async function abrir(error: Error = new TypeError(FALLA)) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: '', component: FormularioComponent },
          { path: 'otra', component: FormularioComponent },
          { path: 'pagos', loadComponent: () => Promise.reject(error) },
        ]),
      ],
    });
    const servicio = TestBed.inject(VersionNuevaService);
    irA = vi.fn();
    Object.assign(servicio, { irA });
    const fixture = TestBed.createComponent(MarcoComponent);
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/');
    const elemento = fixture.nativeElement as HTMLElement;
    const ver = () => {
      fixture.detectChanges();
      return elemento.textContent ?? '';
    };
    const tocar = (texto: string) =>
      [...elemento.querySelectorAll('button')]
        .find((b) => b.textContent?.trim() === texto)!
        .click();
    const fallar = () => router.navigateByUrl('/pagos?mes=3').catch(() => false);
    return { router, servicio, ver, tocar, fallar };
  }

  beforeEach(() => {
    escrito.set(false);
    publicada = () => Promise.resolve(new Response(NUEVA));
    vi.stubGlobal(
      'fetch',
      vi.fn(() => publicada()),
    );
    arranque = document.createElement('script');
    arranque.type = 'text/plain';
    arranque.src = '/main-VIEJO.js';
    document.head.prepend(arranque);
  });

  afterEach(() => {
    arranque.remove();
    vi.unstubAllGlobals();
  });

  it('avisa sin recargar sola, y al aceptar llega a la pantalla elegida', async () => {
    const { router, ver, tocar, fallar } = await abrir();
    await fallar();
    await vi.waitFor(() => expect(ver()).toContain('Hay una versión nueva del ERP'));
    expect(router.url).toBe('/');
    expect(irA).not.toHaveBeenCalled();
    tocar('Recargar');
    await vi.waitFor(() => expect(irA).toHaveBeenCalledWith('/pagos?mes=3'));
  });

  it('con algo escrito pide guardarlo y «Seguir aquí» deja la pantalla como estaba', async () => {
    const { ver, tocar, fallar } = await abrir();
    escrito.set(true);
    await fallar();
    await vi.waitFor(() => expect(ver()).toContain('Guárdelo antes de recargar'));
    tocar('Seguir aquí');
    expect(ver()).toBe('formulario');
    expect(irA).not.toHaveBeenCalled();
  });

  it('sin conexión no habla de versión nueva ni recarga', async () => {
    publicada = () => Promise.reject(new TypeError('Failed to fetch'));
    const { ver, tocar, fallar } = await abrir();
    await fallar();
    await vi.waitFor(() => expect(ver()).toContain('Revise su conexión a internet'));
    expect(ver()).not.toContain('versión nueva');
    tocar('Recargar');
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    await Promise.resolve();
    expect(irA).not.toHaveBeenCalled();
  });

  it('si el servidor responde con error, tampoco recarga', async () => {
    publicada = () => Promise.resolve(new Response('', { status: 503 }));
    const { servicio, fallar } = await abrir();
    await fallar();
    await vi.waitFor(() => expect(servicio.aviso()).toBe('sin-conexion'));
    await servicio.recargar();
    expect(irA).not.toHaveBeenCalled();
  });

  it('otro error de navegación no muestra este aviso', async () => {
    const { servicio, fallar } = await abrir(new Error('otro'));
    await fallar();
    expect(fetch).not.toHaveBeenCalled();
    expect(servicio.aviso()).toBeNull();
  });

  it('si mientras consulta se abrió otra pantalla, no aparece tarde', async () => {
    let responder!: (r: Response) => void;
    publicada = () => new Promise((listo) => (responder = listo));
    const { router, servicio, fallar } = await abrir();
    await fallar();
    await router.navigateByUrl('/otra');
    responder(new Response(NUEVA));
    await new Promise((listo) => setTimeout(listo));
    expect(servicio.aviso()).toBeNull();
  });
});
