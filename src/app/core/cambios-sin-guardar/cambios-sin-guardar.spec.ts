import {
  APP_BASE_HREF,
  BrowserPlatformLocation,
  Location,
  LocationStrategy,
  PathLocationStrategy,
  PlatformLocation,
} from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, RouterOutlet, type Routes } from '@angular/router';

import { empleadosRoutes } from '../../features/empleados/empleados.routes';
import { empresasRoutes } from '../../features/empresas/empresas.routes';
import { AvisoCambiosSinGuardarComponent } from '../../layout/aviso-cambios-sin-guardar.component';
import { AuthService } from '../auth/auth.service';
import {
  cambiosSinGuardarGuard,
  conAvisoDeCambios,
  historialAlCancelar,
} from './cambios-sin-guardar.guard';
import { CambiosSinGuardarService } from './cambios-sin-guardar.service';

const escrito = signal(false);

@Component({ template: 'formulario' })
class FormularioComponent {
  constructor() {
    inject(CambiosSinGuardarService).registrar(escrito);
  }
}

@Component({ template: 'otra' })
class OtraComponent {}

@Component({
  imports: [AvisoCambiosSinGuardarComponent, RouterOutlet],
  template: `<router-outlet /><app-aviso-cambios-sin-guardar />`,
})
class MarcoComponent {}

describe('Cambios sin guardar (F-13)', () => {
  const conSesion = signal(true);
  const cierreAjeno = signal(false);
  const auth = {
    currentUser: () => (conSesion() ? { id: 'u1' } : null),
    cierreEnOtraPestana: cierreAjeno,
  };

  async function abrir() {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          conAvisoDeCambios([
            { path: '', component: FormularioComponent },
            { path: 'grupo', children: [{ path: 'otra', component: OtraComponent }] },
          ]),
        ),
        { provide: AuthService, useValue: auth },
      ],
    });
    const fixture = TestBed.createComponent(MarcoComponent);
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/');
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    const tocar = (texto: string) =>
      [...elemento.querySelectorAll('button')]
        .find((b) => b.textContent?.trim() === texto)!
        .click();
    const ventanas = () => elemento.querySelectorAll('[role="dialog"]').length;
    return { fixture, router, tocar, ventanas };
  }

  beforeEach(() => {
    escrito.set(true);
    conSesion.set(true);
    cierreAjeno.set(false);
  });

  it('sin cambios sale sin preguntar', async () => {
    escrito.set(false);
    const { router } = await abrir();
    expect(await router.navigateByUrl('/grupo/otra')).toBe(true);
  });

  it('al salir pregunta una vez: seguir se queda y descartar sale', async () => {
    const { fixture, router, tocar, ventanas } = await abrir();
    const seguir = router.navigateByUrl('/grupo/otra');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(ventanas()).toBe(1);
    });
    tocar('Seguir editando');
    expect(await seguir).toBe(false);
    expect(router.url).toBe('/');

    const salir = router.navigateByUrl('/grupo/otra');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(ventanas()).toBe(1);
    });
    tocar('Descartar');
    expect(await salir).toBe(true);
    fixture.detectChanges();
    expect(ventanas()).toBe(0);
    // El formulario ya no está: no vuelve a contar.
    expect(TestBed.inject(CambiosSinGuardarService).hayCambios()).toBe(false);
  });

  it('una segunda salida reemplaza la pregunta, no la encadena', async () => {
    await abrir();
    const cambios = TestBed.inject(CambiosSinGuardarService);
    const primera = cambios.puedeSalir();
    const segunda = cambios.puedeSalir();
    expect(await primera).toBe(false);
    cambios.descartar();
    expect(await segunda).toBe(true);
    expect(cambios.pregunta()).toBeNull();
  });

  it('sin sesión no pregunta: ya no se podría guardar', async () => {
    const { router } = await abrir();
    conSesion.set(false);
    expect(await router.navigateByUrl('/grupo/otra')).toBe(true);
  });

  it('si entró otra persona en otra pestaña tampoco pregunta', async () => {
    const { router } = await abrir();
    cierreAjeno.set(true);
    expect(await router.navigateByUrl('/grupo/otra')).toBe(true);
  });

  it('cerrar la pestaña avisa solo con cambios', async () => {
    await abrir();
    const cerrarPestana = () => {
      const evento = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(evento);
      return evento.defaultPrevented;
    };
    expect(cerrarPestana()).toBe(true);
    escrito.set(false);
    expect(cerrarPestana()).toBe(false);
  });

  it('las pantallas que abren formularios en su propio archivo de rutas también lo llevan', () => {
    const hojas = (rutas: Routes): Routes =>
      rutas.flatMap((ruta) => (ruta.children ? hojas(ruta.children) : [ruta]));
    const conPantalla = hojas([...empleadosRoutes, ...empresasRoutes]).filter(
      (ruta) => ruta.loadComponent,
    );
    expect(conPantalla).toHaveLength(10);
    for (const ruta of conPantalla) expect(ruta.canDeactivate).toContain(cambiosSinGuardarGuard);
  });

  it('si la pantalla se va con la pregunta abierta, no reaparece después', async () => {
    const { fixture } = await abrir();
    const cambios = TestBed.inject(CambiosSinGuardarService);
    const salida = cambios.puedeSalir();
    fixture.destroy();
    expect(await salida).toBe(false);
    expect(cambios.pregunta()).toBeNull();
  });

  it('«Atrás» y seguir editando no se salta una pantalla en el historial', async () => {
    escrito.set(false);
    TestBed.configureTestingModule({
      providers: [
        // La misma opción que usa la aplicación, con el historial real del navegador.
        provideRouter(
          conAvisoDeCambios([
            { path: 'uno', component: OtraComponent },
            { path: 'dos', component: OtraComponent },
            { path: 'formulario', component: FormularioComponent },
          ]),
          historialAlCancelar,
        ),
        { provide: PlatformLocation, useClass: BrowserPlatformLocation },
        { provide: Location, useClass: Location },
        { provide: LocationStrategy, useClass: PathLocationStrategy },
        { provide: APP_BASE_HREF, useValue: '/' },
        { provide: AuthService, useValue: auth },
      ],
    });
    const router = TestBed.inject(Router);
    const cambios = TestBed.inject(CambiosSinGuardarService);
    TestBed.createComponent(MarcoComponent).detectChanges();
    router.initialNavigation();
    for (const ruta of ['/uno', '/dos', '/formulario']) await router.navigateByUrl(ruta);

    escrito.set(true);
    history.back();
    await vi.waitFor(() => expect(cambios.pregunta()).not.toBeNull());
    cambios.seguirEditando();
    await vi.waitFor(() => expect(globalThis.location.pathname).toBe('/formulario'));

    escrito.set(false);
    // El navegador vuelve a su lugar de forma asíncrona.
    await new Promise((listo) => setTimeout(listo, 50));
    history.back();
    await vi.waitFor(() => expect(router.url).not.toBe('/formulario'));
    expect(router.url).toBe('/dos');
  });
});
